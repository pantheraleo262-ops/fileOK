// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title CertificateRegistry
 * @dev Hardened multi-institution credential registry with:
 *  - Institution-scoped issuer & revoker permissions (no cross-institution privileges)
 *  - Genuine on-chain two-person batch proposal & distinct second-approver execution
 *  - Deterministic SHA-256 Merkle inclusion-proof verification matching frontend src/lib/merkle.ts
 *  - Certificate, batch, and approval replay protection
 *  - Legacy v1 single-record verification preserved alongside v2/v3 Merkle verification
 */
contract CertificateRegistry {
    bytes32 public constant DEFAULT_ADMIN_ROLE = 0x00;
    uint256 public constant MAX_BATCH_SIZE = 200;

    address public owner;

    enum ProposalStatus {
        NONE,
        PENDING_APPROVAL,
        APPROVED,
        EXECUTED,
        REJECTED
    }

    struct University {
        string name;
        address authorizedSigner;
        bool isActive;
        uint256 registeredAt;
    }

    struct CertificateRecord {
        bytes32 certHash;          // Document SHA-256 digest
        uint256 universityCode;    // Scoped institution ID
        string certId;             // Unique Certificate ID
        string studentRoll;        // Student / recipient identifier
        uint256 timestamp;         // Block timestamp of issuance
        address signer;            // Authorized issuer / executor address
        bool isValid;              // False if revoked
        string revocationReason;   // Recorded revocation reason
    }

    struct BatchProposal {
        bytes32 batchId;
        uint256 universityCode;
        bytes32 merkleRoot;
        uint256 batchSize;
        address proposer;
        address approver;
        ProposalStatus status;
        uint256 proposedAt;
        uint256 approvedAt;
    }

    struct MerkleBatchRecord {
        bytes32 batchId;
        bytes32 merkleRoot;
        uint256 universityCode;
        uint256 batchSize;
        uint256 timestamp;
        address proposer;
        address approver;
    }

    // Admin role mapping (root governance)
    mapping(bytes32 => mapping(address => bool)) private _adminRoles;

    // Strictly institution-scoped authorization
    mapping(uint256 => University) public universities;
    mapping(uint256 => mapping(address => bool)) public institutionIssuers;
    mapping(uint256 => mapping(address => bool)) public institutionRegistrars;
    mapping(uint256 => mapping(address => bool)) public institutionRevokers;

    // Certificate & batch replay protection registries
    mapping(bytes32 => CertificateRecord) public certificates;
    mapping(string => bytes32) public certIdToHash;
    mapping(bytes32 => BatchProposal) public batchProposals;
    mapping(bytes32 => MerkleBatchRecord) public merkleBatches;
    mapping(bytes32 => bool) public revokedLeaves;
    mapping(string => uint256) public revokedCertUniversity;
    mapping(string => string) public certRevocationReasons;
    uint256[] public registeredUniversityCodes;

    // Events
    event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender);
    event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender);
    event UniversityRegistered(uint256 indexed universityCode, string name, address indexed signer);
    event InstitutionRoleUpdated(
        uint256 indexed universityCode,
        address indexed account,
        string roleName,
        bool enabled
    );
    event BatchProposed(
        bytes32 indexed batchId,
        uint256 indexed universityCode,
        bytes32 indexed merkleRoot,
        uint256 batchSize,
        address proposer
    );
    event BatchApproved(
        bytes32 indexed batchId,
        uint256 indexed universityCode,
        address indexed approver,
        bool approved
    );
    event MerkleBatchAnchored(
        bytes32 indexed batchId,
        bytes32 indexed merkleRoot,
        uint256 indexed universityCode,
        uint256 batchSize,
        address proposer,
        address approver,
        uint256 timestamp
    );
    event CertificateIssued(
        bytes32 indexed certHash,
        uint256 indexed universityCode,
        string certId,
        string studentRoll,
        address signer,
        uint256 timestamp
    );
    event BatchIssued(uint256 indexed universityCode, uint256 count, uint256 timestamp);
    event CertificateRevoked(
        bytes32 indexed certHash,
        string certId,
        uint256 indexed universityCode,
        string reason,
        address indexed revoker,
        uint256 timestamp
    );

    modifier onlyAdmin() {
        require(_adminRoles[DEFAULT_ADMIN_ROLE][msg.sender], "AccessControl: caller is not registry admin");
        _;
    }

    modifier onlyInstitutionIssuer(uint256 _universityCode) {
        University memory u = universities[_universityCode];
        require(u.isActive, "Institution registry inactive or unlisted");
        require(
            msg.sender == u.authorizedSigner || institutionIssuers[_universityCode][msg.sender],
            "InstitutionRBAC: caller not authorized issuer for this institution"
        );
        _;
    }

    modifier onlyInstitutionRegistrar(uint256 _universityCode) {
        University memory u = universities[_universityCode];
        require(u.isActive, "Institution registry inactive or unlisted");
        require(
            institutionRegistrars[_universityCode][msg.sender] || msg.sender == u.authorizedSigner,
            "InstitutionRBAC: caller not authorized registrar for this institution"
        );
        _;
    }

    constructor() {
        owner = msg.sender;
        _adminRoles[DEFAULT_ADMIN_ROLE][msg.sender] = true;
        emit RoleGranted(DEFAULT_ADMIN_ROLE, msg.sender, msg.sender);

        // Seed default demo institution registries
        _registerUniversity(1042, "Institution 1042 Registry", msg.sender);
        _registerUniversity(2091, "Institution 2091 Registry", msg.sender);
        _registerUniversity(3054, "Institution 3054 Registry", msg.sender);
    }

    function hasRole(bytes32 role, address account) public view returns (bool) {
        return _adminRoles[role][account];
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

        institutionIssuers[_code][_signer] = true;
        institutionRegistrars[_code][_signer] = true;
        institutionRevokers[_code][_signer] = true;

        emit UniversityRegistered(_code, _name, _signer);
    }

    function registerUniversity(
        uint256 _universityCode,
        string calldata _name,
        address _signer
    ) external onlyAdmin {
        _registerUniversity(_universityCode, _name, _signer);
    }

    function setInstitutionIssuer(uint256 _universityCode, address _account, bool _enabled) external onlyAdmin {
        require(universities[_universityCode].isActive, "Institution registry inactive");
        require(_account != address(0), "Invalid zero address");
        institutionIssuers[_universityCode][_account] = _enabled;
        emit InstitutionRoleUpdated(_universityCode, _account, "ISSUER", _enabled);
    }

    function setInstitutionRegistrar(uint256 _universityCode, address _account, bool _enabled) external onlyAdmin {
        require(universities[_universityCode].isActive, "Institution registry inactive");
        require(_account != address(0), "Invalid zero address");
        institutionRegistrars[_universityCode][_account] = _enabled;
        emit InstitutionRoleUpdated(_universityCode, _account, "REGISTRAR", _enabled);
    }

    function setInstitutionRevoker(uint256 _universityCode, address _account, bool _enabled) external onlyAdmin {
        require(universities[_universityCode].isActive, "Institution registry inactive");
        require(_account != address(0), "Invalid zero address");
        institutionRevokers[_universityCode][_account] = _enabled;
        emit InstitutionRoleUpdated(_universityCode, _account, "REVOKER", _enabled);
    }

    /**
     * @notice Step 1 (Two-Person Approval): Clerk / authorized issuer proposes a batch Merkle root.
     */
    function proposeBatch(
        bytes32 _batchId,
        uint256 _universityCode,
        bytes32 _merkleRoot,
        uint256 _batchSize
    ) external onlyInstitutionIssuer(_universityCode) {
        require(_batchId != bytes32(0), "Invalid empty batch ID");
        require(_merkleRoot != bytes32(0), "Invalid empty Merkle root");
        require(_batchSize > 0 && _batchSize <= MAX_BATCH_SIZE, "Invalid batch size");
        require(batchProposals[_batchId].status == ProposalStatus.NONE, "Replay rejected: batch ID already proposed");
        require(merkleBatches[_merkleRoot].timestamp == 0, "Replay rejected: Merkle root already anchored");

        batchProposals[_batchId] = BatchProposal({
            batchId: _batchId,
            universityCode: _universityCode,
            merkleRoot: _merkleRoot,
            batchSize: _batchSize,
            proposer: msg.sender,
            approver: address(0),
            status: ProposalStatus.PENDING_APPROVAL,
            proposedAt: block.timestamp,
            approvedAt: 0
        });

        emit BatchProposed(_batchId, _universityCode, _merkleRoot, _batchSize, msg.sender);
    }

    /**
     * @notice Step 2 (Two-Person Approval): Distinct Registrar from the same institution approves & anchors root.
     */
    function approveAndAnchorBatch(bytes32 _batchId, bool _approve) external {
        BatchProposal storage p = batchProposals[_batchId];
        require(p.status == ProposalStatus.PENDING_APPROVAL, "Proposal not pending approval");

        University memory u = universities[p.universityCode];
        require(u.isActive, "Institution registry inactive");
        require(
            institutionRegistrars[p.universityCode][msg.sender] || msg.sender == u.authorizedSigner,
            "InstitutionRBAC: caller not authorized registrar for this institution"
        );
        require(msg.sender != p.proposer, "Two-person violation: proposer cannot approve own batch");

        p.approver = msg.sender;
        p.approvedAt = block.timestamp;

        if (!_approve) {
            p.status = ProposalStatus.REJECTED;
            emit BatchApproved(_batchId, p.universityCode, msg.sender, false);
            return;
        }

        require(merkleBatches[p.merkleRoot].timestamp == 0, "Replay rejected: Merkle root already anchored");

        p.status = ProposalStatus.EXECUTED;
        merkleBatches[p.merkleRoot] = MerkleBatchRecord({
            batchId: _batchId,
            merkleRoot: p.merkleRoot,
            universityCode: p.universityCode,
            batchSize: p.batchSize,
            timestamp: block.timestamp,
            proposer: p.proposer,
            approver: msg.sender
        });

        emit BatchApproved(_batchId, p.universityCode, msg.sender, true);
        emit MerkleBatchAnchored(
            _batchId,
            p.merkleRoot,
            p.universityCode,
            p.batchSize,
            p.proposer,
            msg.sender,
            block.timestamp
        );
    }

    /**
     * @notice Direct single issuance (strictly institution-scoped, replay-protected).
     */
    function issueCertificate(
        bytes32 _certHash,
        uint256 _universityCode,
        string calldata _certId,
        string calldata _studentRoll
    ) external onlyInstitutionIssuer(_universityCode) {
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
     * @notice Batch anchor multiple graduate certificates (strictly institution-scoped).
     */
    function issueBatch(
        bytes32[] calldata _certHashes,
        uint256 _universityCode,
        string[] calldata _certIds,
        string[] calldata _studentRolls
    ) external onlyInstitutionIssuer(_universityCode) {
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
     * @notice Computes deterministic SHA-256 leaf hash matching FILEOK-MERKLE-SHA256-V1.
     */
    function computeLeafHash(
        string calldata _certId,
        bytes32 _documentSha256,
        uint256 _universityCode
    ) public pure returns (bytes32) {
        return sha256(abi.encodePacked(uint8(0x00), _certId, _documentSha256, _universityCode));
    }

    function _hashMerklePair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a <= b
            ? sha256(abi.encodePacked(uint8(0x01), a, b))
            : sha256(abi.encodePacked(uint8(0x01), b, a));
    }

    /**
     * @notice Verifies SHA-256 Merkle inclusion proof against a candidate root.
     */
    function verifyMerkleProof(
        bytes32 _merkleRoot,
        bytes32 _leaf,
        bytes32[] calldata _proof
    ) public pure returns (bool) {
        bytes32 computed = _leaf;
        for (uint256 i = 0; i < _proof.length; i++) {
            computed = _hashMerklePair(computed, _proof[i]);
        }
        return computed == _merkleRoot;
    }

    /**
     * @notice Full on-chain verification for Merkle-anchored credentials.
     */
    function verifyCertificateWithProof(
        bytes32 _documentSha256,
        uint256 _universityCode,
        string calldata _certId,
        bytes32 _merkleRoot,
        bytes32[] calldata _proof
    )
        external
        view
        returns (
            bool anchored,
            bool proofValid,
            bool isRevoked,
            uint256 timestamp,
            address proposer,
            address approver,
            string memory revocationReason
        )
    {
        MerkleBatchRecord memory batch = merkleBatches[_merkleRoot];
        if (batch.timestamp == 0 || batch.universityCode != _universityCode) {
            return (false, false, false, 0, address(0), address(0), "");
        }

        bytes32 leaf = computeLeafHash(_certId, _documentSha256, _universityCode);
        bool included = verifyMerkleProof(_merkleRoot, leaf, _proof);
        bool revoked = revokedLeaves[leaf] || (certificates[_documentSha256].timestamp != 0 && !certificates[_documentSha256].isValid);
        string memory reason = revoked ? certRevocationReasons[_certId] : "";

        return (
            true,
            included,
            revoked,
            batch.timestamp,
            batch.proposer,
            batch.approver,
            reason
        );
    }

    /**
     * @notice Legacy v1 verification preserved for single-anchored certificates.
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
     * @notice Institution-scoped revocation (supports both legacy certificates and Merkle-anchored leaves).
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
            msg.sender == u.authorizedSigner || institutionRevokers[record.universityCode][msg.sender],
            "InstitutionRBAC: unauthorized to revoke credential for this institution"
        );

        record.isValid = false;
        record.revocationReason = _reason;
        certRevocationReasons[record.certId] = _reason;

        bytes32 leaf = computeLeafHash(record.certId, _certHash, record.universityCode);
        revokedLeaves[leaf] = true;

        emit CertificateRevoked(_certHash, record.certId, record.universityCode, _reason, msg.sender, block.timestamp);
    }

    /**
     * @notice Revokes a Merkle-anchored certificate even if individual leaf was not unpacked on-chain.
     */
    function revokeMerkleLeaf(
        bytes32 _documentSha256,
        uint256 _universityCode,
        string calldata _certId,
        bytes32 _merkleRoot,
        bytes32[] calldata _proof,
        string calldata _reason
    ) external {
        require(bytes(_reason).length > 0, "Revocation reason required");
        University memory u = universities[_universityCode];
        require(u.isActive, "Institution registry inactive");
        require(
            msg.sender == u.authorizedSigner || institutionRevokers[_universityCode][msg.sender],
            "InstitutionRBAC: unauthorized to revoke credential for this institution"
        );

        MerkleBatchRecord memory batch = merkleBatches[_merkleRoot];
        require(batch.timestamp != 0 && batch.universityCode == _universityCode, "Batch root mismatch");

        bytes32 leaf = computeLeafHash(_certId, _documentSha256, _universityCode);
        require(verifyMerkleProof(_merkleRoot, leaf, _proof), "Invalid Merkle inclusion proof");
        require(!revokedLeaves[leaf], "Certificate already revoked");

        revokedLeaves[leaf] = true;
        certRevocationReasons[_certId] = _reason;
        revokedCertUniversity[_certId] = _universityCode;

        emit CertificateRevoked(_documentSha256, _certId, _universityCode, _reason, msg.sender, block.timestamp);
    }
}
