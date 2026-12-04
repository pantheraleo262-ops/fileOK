// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title CertificateRegistry
 * @dev Hardened multi-institution credential registry with native role-based access control,
 * replay protection, bounded batch validation, and Merkle root anchoring.
 */
contract CertificateRegistry {
    // OpenZeppelin-style role identifiers (implemented natively with zero external imports)
    bytes32 public constant DEFAULT_ADMIN_ROLE = 0x00;
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant REVOKER_ROLE = keccak256("REVOKER_ROLE");

    uint256 public constant MAX_BATCH_SIZE = 200;

    address public owner;

    struct University {
        string name;
        address authorizedSigner;
        bool isActive;
        uint256 registeredAt;
    }

    struct CertificateRecord {
        bytes32 certHash;          // SHA-256 or Keccak256 fingerprint
        uint256 universityCode;    // Institution registry code
        string certId;             // Unique verifiable Certificate ID
        string studentRoll;        // Student / recipient identifier
        uint256 timestamp;         // Block timestamp of issuance
        address signer;            // Authorized signer address
        bool isValid;              // False if revoked
        string revocationReason;   // Public revocation reason
    }

    struct MerkleBatchRecord {
        bytes32 merkleRoot;
        uint256 universityCode;
        uint256 batchSize;
        uint256 timestamp;
        address signer;
    }

    mapping(bytes32 => mapping(address => bool)) private _roles;
    mapping(uint256 => University) public universities;
    mapping(uint256 => mapping(address => bool)) public universityRevokers;
    mapping(bytes32 => CertificateRecord) public certificates;
    mapping(string => bytes32) public certIdToHash;
    mapping(bytes32 => MerkleBatchRecord) public merkleBatches;
    uint256[] public registeredUniversityCodes;

    // Events
    event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender);
    event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender);
    event UniversityRegistered(uint256 indexed universityCode, string name, address indexed signer);
    event UniversityRevokerUpdated(uint256 indexed universityCode, address indexed revoker, bool enabled);
    event CertificateIssued(
        bytes32 indexed certHash,
        uint256 indexed universityCode,
        string certId,
        string studentRoll,
        address signer,
        uint256 timestamp
    );
    event BatchIssued(uint256 indexed universityCode, uint256 count, uint256 timestamp);
    event MerkleBatchAnchored(
        bytes32 indexed merkleRoot,
        uint256 indexed universityCode,
        uint256 batchSize,
        address indexed signer,
        uint256 timestamp
    );
    event CertificateRevoked(bytes32 indexed certHash, string reason, address indexed revoker, uint256 timestamp);

    modifier onlyRole(bytes32 role) {
        require(_roles[role][msg.sender], "AccessControl: caller lacks required role");
        _;
    }

    modifier onlyUniversityIssuer(uint256 _universityCode) {
        University memory u = universities[_universityCode];
        require(u.isActive, "Institution registry inactive or unlisted");
        require(
            msg.sender == u.authorizedSigner || _roles[ISSUER_ROLE][msg.sender] || _roles[DEFAULT_ADMIN_ROLE][msg.sender],
            "Caller not authorized to issue for this institution"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ISSUER_ROLE, msg.sender);
        _grantRole(REVOKER_ROLE, msg.sender);

        // Seed default demo institution registries
        _registerUniversity(1042, "Haryana State Tech University", msg.sender);
        _registerUniversity(2091, "Delhi Technological University", msg.sender);
        _registerUniversity(3054, "National Institute of Technology", msg.sender);
    }

    function hasRole(bytes32 role, address account) public view returns (bool) {
        return _roles[role][account];
    }

    function grantRole(bytes32 role, address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(account != address(0), "Invalid zero address");
        _grantRole(role, account);
    }

    function revokeRole(bytes32 role, address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(account != owner || role != DEFAULT_ADMIN_ROLE, "Cannot revoke root admin");
        if (_roles[role][account]) {
            _roles[role][account] = false;
            emit RoleRevoked(role, account, msg.sender);
        }
    }

    function _grantRole(bytes32 role, address account) internal {
        if (!_roles[role][account]) {
            _roles[role][account] = true;
            emit RoleGranted(role, account, msg.sender);
        }
    }

    function _registerUniversity(uint256 _code, string memory _name, address _signer) internal {
        require(_code != 0, "Invalid institution code");
        require(bytes(_name).length > 0, "Institution name required");
        require(_signer != address(0), "Invalid signer address");

        if (!universities[_code].isActive) {
            registeredUniversityCodes.push(_code);
        }
        universities[_code] = University({
            name: _name,
            authorizedSigner: _signer,
            isActive: true,
            registeredAt: block.timestamp
        });
        _grantRole(ISSUER_ROLE, _signer);
        emit UniversityRegistered(_code, _name, _signer);
    }

    function registerUniversity(
        uint256 _universityCode,
        string calldata _name,
        address _signer
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _registerUniversity(_universityCode, _name, _signer);
    }

    function setUniversityRevoker(
        uint256 _universityCode,
        address _revoker,
        bool _enabled
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(universities[_universityCode].isActive, "Institution registry inactive");
        require(_revoker != address(0), "Invalid revoker address");
        universityRevokers[_universityCode][_revoker] = _enabled;
        emit UniversityRevokerUpdated(_universityCode, _revoker, _enabled);
    }

    /**
     * @notice Issue and anchor a single academic credential digital fingerprint
     */
    function issueCertificate(
        bytes32 _certHash,
        uint256 _universityCode,
        string calldata _certId,
        string calldata _studentRoll
    ) external onlyUniversityIssuer(_universityCode) {
        require(_certHash != bytes32(0), "Invalid empty fingerprint");
        require(bytes(_certId).length > 0, "Certificate ID required");
        require(bytes(_studentRoll).length > 0, "Student roll required");
        require(certificates[_certHash].timestamp == 0, "Replay rejected: fingerprint already anchored");
        require(certIdToHash[_certId] == bytes32(0), "Replay rejected: certificate ID already registered");

        certificates[_certHash] = CertificateRecord({
            certHash: _certHash,
            universityCode: _universityCode,
            certId: _certId,
            studentRoll: _studentRoll,
            timestamp: block.timestamp,
            signer: msg.sender,
            isValid: true,
            revocationReason: ""
        });

        certIdToHash[_certId] = _certHash;

        emit CertificateIssued(_certHash, _universityCode, _certId, _studentRoll, msg.sender, block.timestamp);
    }

    /**
     * @notice Batch anchor multiple graduate certificates with strict non-empty and replay checks
     */
    function issueBatch(
        bytes32[] calldata _certHashes,
        uint256 _universityCode,
        string[] calldata _certIds,
        string[] calldata _studentRolls
    ) external onlyUniversityIssuer(_universityCode) {
        uint256 length = _certHashes.length;
        require(length > 0, "Malformed batch: batch cannot be empty");
        require(length <= MAX_BATCH_SIZE, "Malformed batch: exceeds max batch size");
        require(
            length == _certIds.length && length == _studentRolls.length,
            "Malformed batch: array length mismatch"
        );

        for (uint256 i = 0; i < length; i++) {
            bytes32 cHash = _certHashes[i];
            string calldata cId = _certIds[i];
            string calldata sRoll = _studentRolls[i];

            require(cHash != bytes32(0), "Malformed batch: zero fingerprint");
            require(bytes(cId).length > 0, "Malformed batch: empty certificate ID");
            require(bytes(sRoll).length > 0, "Malformed batch: empty student roll");
            require(certificates[cHash].timestamp == 0, "Replay rejected: duplicate fingerprint");
            require(certIdToHash[cId] == bytes32(0), "Replay rejected: duplicate certificate ID");

            certificates[cHash] = CertificateRecord({
                certHash: cHash,
                universityCode: _universityCode,
                certId: cId,
                studentRoll: sRoll,
                timestamp: block.timestamp,
                signer: msg.sender,
                isValid: true,
                revocationReason: ""
            });

            certIdToHash[cId] = cHash;

            emit CertificateIssued(cHash, _universityCode, cId, sRoll, msg.sender, block.timestamp);
        }

        emit BatchIssued(_universityCode, length, block.timestamp);
    }

    /**
     * @notice Anchor a compressed Merkle root for gas-efficient batch verification
     */
    function issueBatchRoot(
        bytes32 _merkleRoot,
        uint256 _universityCode,
        uint256 _batchSize
    ) external onlyUniversityIssuer(_universityCode) {
        require(_merkleRoot != bytes32(0), "Invalid empty Merkle root");
        require(_batchSize > 0 && _batchSize <= MAX_BATCH_SIZE, "Invalid Merkle batch size");
        require(merkleBatches[_merkleRoot].timestamp == 0, "Replay rejected: Merkle root already anchored");

        merkleBatches[_merkleRoot] = MerkleBatchRecord({
            merkleRoot: _merkleRoot,
            universityCode: _universityCode,
            batchSize: _batchSize,
            timestamp: block.timestamp,
            signer: msg.sender
        });

        emit MerkleBatchAnchored(_merkleRoot, _universityCode, _batchSize, msg.sender, block.timestamp);
    }

    /**
     * @notice Verify a certificate by its digital fingerprint
     */
    function verifyCertificate(bytes32 _certHash)
        external
        view
        returns (
            bool exists,
            bool isValid,
            uint256 universityCode,
            string memory universityName,
            string memory certId,
            string memory studentRoll,
            uint256 timestamp,
            address signer,
            string memory revocationReason
        )
    {
        CertificateRecord memory record = certificates[_certHash];
        if (record.timestamp == 0) {
            return (false, false, 0, "", "", "", 0, address(0), "");
        }
        string memory uName = universities[record.universityCode].name;
        return (
            true,
            record.isValid,
            record.universityCode,
            uName,
            record.certId,
            record.studentRoll,
            record.timestamp,
            record.signer,
            record.revocationReason
        );
    }

    /**
     * @notice Revoke a certificate with strict role-based authorization and non-empty reason
     */
    function revokeCertificate(bytes32 _certHash, string calldata _reason) external {
        require(_certHash != bytes32(0), "Invalid empty fingerprint");
        require(bytes(_reason).length > 0, "Revocation reason required");

        CertificateRecord storage record = certificates[_certHash];
        require(record.timestamp != 0, "Certificate not found");
        require(record.isValid, "Certificate already revoked");

        University memory u = universities[record.universityCode];
        require(u.isActive, "Institution registry inactive");
        require(
            msg.sender == u.authorizedSigner ||
                universityRevokers[record.universityCode][msg.sender] ||
                _roles[REVOKER_ROLE][msg.sender] ||
                _roles[DEFAULT_ADMIN_ROLE][msg.sender],
            "AccessControl: unauthorized to revoke credential"
        );

        record.isValid = false;
        record.revocationReason = _reason;

        emit CertificateRevoked(_certHash, _reason, msg.sender, block.timestamp);
    }
}
