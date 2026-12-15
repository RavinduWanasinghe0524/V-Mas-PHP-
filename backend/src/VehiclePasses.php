<?php
declare(strict_types=1);
require_once __DIR__ . '/PassFaculties.php';

function passFacultyMap(): array {
    $map = [];
    foreach (rows('SELECT f.name AS faculty, d.name AS department FROM pass_faculties f JOIN pass_departments d ON d.faculty_id = f.id AND d.is_deleted = 0 WHERE f.is_deleted = 0 ORDER BY f.name, d.name') as $row) $map[$row['faculty']][] = $row['department'];
    return $map;
}
route('GET', '/api/vehicle-passes/faculties', fn() => reply(passFacultyMap()));
route('GET', '/api/vehicle-passes/faculty-directory', function () {
    requireRole('ADMIN'); $deleted = ($_GET['deleted'] ?? '') === '1' ? 1 : 0;
    reply(array_map('dto', rows('SELECT * FROM pass_faculties WHERE is_deleted = ? ORDER BY name', [$deleted])));
});
route('POST', '/api/vehicle-passes/faculty-directory', function () {
    $user = requireRole('ADMIN'); $name = trim((string)requireField(body(), 'name'));
    if (strlen($name) > 100) fail('Faculty name is too long');
    if (row('SELECT id FROM pass_faculties WHERE name = ?', [$name])) fail('Faculty already exists; restore it if deleted', 409);
    $id = insertRow('pass_faculties', ['name' => $name, 'created_by' => $user['user_name'], 'created_at' => now()]);
    reply(dto(byId('pass_faculties', $id)), 'Faculty added', 201);
});
route('DELETE', '/api/vehicle-passes/faculty-directory/{id}', function ($p) {
    $user = requireRole('ADMIN'); $id = (int)$p['id']; $record = byId('pass_faculties', $id);
    if ((int)$record['is_deleted']) fail('Faculty is already deleted', 409);
    updateRow('pass_faculties', $id, ['is_deleted' => 1, 'deleted_by' => $user['user_name'], 'deleted_at' => now()]);
    reply(null, 'Faculty deleted');
});
route('PATCH', '/api/vehicle-passes/faculty-directory/{id}/restore', function ($p) {
    requireRole('ADMIN'); $id = (int)$p['id']; $record = byId('pass_faculties', $id);
    if (!(int)$record['is_deleted']) fail('Faculty is not deleted', 409);
    updateRow('pass_faculties', $id, ['is_deleted' => 0, 'deleted_by' => null, 'deleted_at' => null]);
    reply(dto(byId('pass_faculties', $id)), 'Faculty restored');
});
route('GET', '/api/vehicle-passes/department-directory', function () {
    requireRole('ADMIN'); $deleted = ($_GET['deleted'] ?? '') === '1' ? 1 : 0;
    reply(array_map('dto', rows('SELECT d.*, f.name AS faculty FROM pass_departments d JOIN pass_faculties f ON f.id = d.faculty_id WHERE d.is_deleted = ? ORDER BY f.name, d.name', [$deleted])));
});
route('POST', '/api/vehicle-passes/department-directory', function () {
    $user = requireRole('ADMIN'); $data = body(); $name = trim((string)requireField($data, 'name')); $facultyId = (int)requireField($data, 'facultyId');
    if (strlen($name) > 150) fail('Department name is too long');
    $faculty = byId('pass_faculties', $facultyId); if ((int)$faculty['is_deleted']) fail('Restore faculty first', 409);
    if (row('SELECT id FROM pass_departments WHERE faculty_id = ? AND name = ?', [$facultyId, $name])) fail('Department already exists; restore it if deleted', 409);
    $id = insertRow('pass_departments', ['faculty_id' => $facultyId, 'name' => $name, 'created_by' => $user['user_name'], 'created_at' => now()]);
    reply(dto(byId('pass_departments', $id)), 'Department added', 201);
});
route('DELETE', '/api/vehicle-passes/department-directory/{id}', function ($p) {
    $user = requireRole('ADMIN'); $id = (int)$p['id']; $record = byId('pass_departments', $id);
    if ((int)$record['is_deleted']) fail('Department is already deleted', 409);
    updateRow('pass_departments', $id, ['is_deleted' => 1, 'deleted_by' => $user['user_name'], 'deleted_at' => now()]);
    reply(null, 'Department deleted');
});
route('PATCH', '/api/vehicle-passes/department-directory/{id}/restore', function ($p) {
    requireRole('ADMIN'); $id = (int)$p['id']; $record = byId('pass_departments', $id);
    if (!(int)$record['is_deleted']) fail('Department is not deleted', 409);
    $faculty = byId('pass_faculties', (int)$record['faculty_id']); if ((int)$faculty['is_deleted']) fail('Restore faculty first', 409);
    updateRow('pass_departments', $id, ['is_deleted' => 0, 'deleted_by' => null, 'deleted_at' => null]);
    reply(dto(byId('pass_departments', $id)), 'Department restored');
});

function passApproverEmail(string $stage, string $faculty, string $department): string {
    return (string)(scalar('SELECT email FROM pass_approvers WHERE stage = ? AND faculty = ? AND department = ? AND is_deleted = 0', [$stage, $faculty, $stage === 'HOD' ? $department : '']) ?: '');
}

function approverAudit(int $id, string $action, ?string $old, ?string $new, string $by): void {
    query('INSERT INTO pass_approver_audits (approver_id, action, old_email, new_email, changed_by, changed_at) VALUES (?, ?, ?, ?, ?, ?)', [$id, $action, $old, $new, $by, now()]);
}
route('GET', '/api/vehicle-passes/approvers', function () {
    requireRole('ADMIN');
    reply(array_map('dto', rows('SELECT * FROM pass_approvers WHERE is_deleted = ? ORDER BY faculty, stage, department', [($_GET['deleted'] ?? '') === '1' ? 1 : 0])));
});
route('POST', '/api/vehicle-passes/approvers', function () {
    $user = requireRole('ADMIN'); $data = body();
    $stage = strtoupper(trim((string)requireField($data, 'stage')));
    $faculty = trim((string)requireField($data, 'faculty'));
    $department = $stage === 'HOD' ? trim((string)requireField($data, 'department')) : '';
    $email = trim((string)requireField($data, 'email'));
    if (!in_array($stage, ['HOD', 'DEAN'], true) || !isset(PASS_FACULTIES[$faculty]) || ($stage === 'HOD' && !in_array($department, PASS_FACULTIES[$faculty], true)) || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Invalid approver details');
    if (row('SELECT id FROM pass_approvers WHERE stage = ? AND faculty = ? AND department = ?', [$stage, $faculty, $department])) fail('This approver already exists; edit or restore it', 409);
    db()->beginTransaction();
    try { $id = insertRow('pass_approvers', ['stage' => $stage, 'faculty' => $faculty, 'department' => $department, 'email' => $email, 'created_by' => $user['user_name'], 'created_at' => now()]); approverAudit($id, 'CREATED', null, $email, $user['user_name']); db()->commit(); }
    catch (Throwable $e) { db()->rollBack(); throw $e; }
    reply(dto(byId('pass_approvers', $id)), 'Approver added', 201);
});
route('PUT', '/api/vehicle-passes/approvers/{id}', function ($p) {
    $user = requireRole('ADMIN'); $id = (int)$p['id']; $old = byId('pass_approvers', $id);
    if ((int)$old['is_deleted']) fail('Restore this approver before editing', 409);
    $email = trim((string)requireField(body(), 'email'));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Invalid email address');
    db()->beginTransaction();
    try { updateRow('pass_approvers', $id, ['email' => $email, 'updated_by' => $user['user_name'], 'updated_at' => now()]); approverAudit($id, 'UPDATED', $old['email'], $email, $user['user_name']); db()->commit(); }
    catch (Throwable $e) { db()->rollBack(); throw $e; }
    reply(dto(byId('pass_approvers', $id)), 'Approver updated');
});
route('DELETE', '/api/vehicle-passes/approvers/{id}', function ($p) {
    $user = requireRole('ADMIN'); $id = (int)$p['id']; $old = byId('pass_approvers', $id);
    if ((int)$old['is_deleted']) fail('Approver is already deleted', 409);
    db()->beginTransaction();
    try { updateRow('pass_approvers', $id, ['is_deleted' => 1, 'deleted_by' => $user['user_name'], 'deleted_at' => now()]); approverAudit($id, 'DELETED', $old['email'], null, $user['user_name']); db()->commit(); }
    catch (Throwable $e) { db()->rollBack(); throw $e; }
    reply(null, 'Approver deleted');
});
route('PATCH', '/api/vehicle-passes/approvers/{id}/restore', function ($p) {
    $user = requireRole('ADMIN'); $id = (int)$p['id']; $old = byId('pass_approvers', $id);
    if (!(int)$old['is_deleted']) fail('Approver is not deleted', 409);
    db()->beginTransaction();
    try { updateRow('pass_approvers', $id, ['is_deleted' => 0, 'deleted_by' => null, 'deleted_at' => null]); approverAudit($id, 'RESTORED', null, $old['email'], $user['user_name']); db()->commit(); }
    catch (Throwable $e) { db()->rollBack(); throw $e; }
    reply(dto(byId('pass_approvers', $id)), 'Approver restored');
});
route('GET', '/api/vehicle-passes/approvers/{id}/history', function ($p) {
    requireRole('ADMIN'); byId('pass_approvers', (int)$p['id']);
    reply(array_map('dto', rows('SELECT * FROM pass_approver_audits WHERE approver_id = ? ORDER BY id DESC', [(int)$p['id']])));
});

function emailPassApprover(array $pass, string $stage, ?callable $sender = null): bool {
    $email = passApproverEmail($stage, $pass['faculty'], $pass['department']);
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || ($sender === null && !envv('SENDGRID_API_KEY', ''))) return false;
    $token = bin2hex(random_bytes(32));
    $hash = hash('sha256', $token);
    updateRow('vehicle_passes', (int)$pass['id'], [
        'approval_token_hash' => $hash,
        'approval_token_expires_at' => date('Y-m-d H:i:s', time() + 14 * 86400),
    ]);
    $url = rtrim((string)envv('FRONTEND_URL', 'http://localhost:3000'), '/') . '/approve-pass?token=' . $token;
    $label = $stage === 'HOD' ? 'Head of Department' : 'Dean';
    try {
        $sent = ($sender ?? 'sendEmail')($email, "Vehicle pass {$pass['pass_code']} needs $label approval", '<p>A vehicle pass application needs your review.</p><p>Faculty: ' . htmlspecialchars($pass['faculty'], ENT_QUOTES) . '<br>Department: ' . htmlspecialchars($pass['department'], ENT_QUOTES) . '</p><p><a href="' . htmlspecialchars($url, ENT_QUOTES) . '">Review application</a></p>');
    } catch (Throwable $error) {
        $sent = false;
        error_log('Pass approval email failed: ' . $error->getMessage());
    }
    if (!$sent) query('UPDATE vehicle_passes SET approval_token_hash = ?, approval_token_expires_at = ? WHERE id = ? AND approval_token_hash = ?', [$pass['approval_token_hash'] ?? null, $pass['approval_token_expires_at'] ?? null, $pass['id'], $hash]);
    return $sent;
}

route('GET', '/api/vehicle-passes/approval/{token}', function ($p) {
    $pass = row('SELECT * FROM vehicle_passes WHERE is_deleted = 0 AND approval_token_hash = ? AND approval_token_expires_at > ? AND status IN (?, ?)', [hash('sha256', $p['token']), now(), 'PENDING_HOD', 'PENDING_DEAN']);
    if (!$pass) fail('Approval link is invalid or expired', 404);
    reply(['passCode' => $pass['pass_code'], 'applicantName' => $pass['applicant_name'], 'faculty' => $pass['faculty'], 'department' => $pass['department'], 'vehicleRegNumber' => $pass['vehicle_reg_number'], 'status' => $pass['status']]);
});

function decidePassApproval(string $token, string $decision, ?callable $sender = null): array {
    $decision = strtoupper($decision);
    if (!in_array($decision, ['APPROVE', 'REJECT'], true)) fail('Invalid decision');
    $hash = hash('sha256', $token);
    $pass = row('SELECT * FROM vehicle_passes WHERE is_deleted = 0 AND approval_token_hash = ? AND approval_token_expires_at > ? AND status IN (?, ?)', [$hash, now(), 'PENDING_HOD', 'PENDING_DEAN']);
    if (!$pass) fail('Approval link is invalid or expired', 404);
    $isHod = $pass['status'] === 'PENDING_HOD';
    $next = $decision === 'REJECT' ? 'REJECTED' : ($isHod ? 'PENDING_DEAN' : 'APPROVED');
    $stmt = db()->prepare('UPDATE vehicle_passes SET status = ?, approval_token_hash = NULL, approval_token_expires_at = NULL, updated_at = ?, ' . ($decision === 'APPROVE' ? ($isHod ? 'hod_approved_at' : 'dean_approved_at') . ' = ?' : 'rejection_reason = ?') . ' WHERE id = ? AND approval_token_hash = ? AND status = ?');
    $stmt->execute([$next, now(), $decision === 'APPROVE' ? now() : 'Declined by approver', $pass['id'], $hash, $pass['status']]);
    if ($stmt->rowCount() !== 1) fail('This approval has already been used', 409);
    $emailSent = $next === 'PENDING_DEAN' ? emailPassApprover(byId('vehicle_passes', (int)$pass['id'], true), 'DEAN', $sender) : null;
    return ['status' => $next, 'emailSent' => $emailSent];
}

route('POST', '/api/vehicle-passes/approval/{token}', function ($p) {
    $result = decidePassApproval($p['token'], (string)(body()['decision'] ?? ''));
    reply($result, $result['emailSent'] === false ? 'Decision recorded; Dean email could not be sent' : 'Decision recorded');
});

route('POST', '/api/vehicle-passes/{id}/resend-approval', function ($p) {
    requireRole('ADMIN', 'CONTROLLER');
    $pass = byId('vehicle_passes', (int)$p['id']);
    $stage = match ($pass['status']) { 'PENDING_HOD' => 'HOD', 'PENDING_DEAN' => 'DEAN', default => null };
    if (!$stage) fail('This application is not awaiting approval', 409);
    if (!envv('SENDGRID_API_KEY', '') || !filter_var(passApproverEmail($stage, $pass['faculty'], $pass['department']), FILTER_VALIDATE_EMAIL)) fail('Approver email or SendGrid is not configured', 409);
    if (!emailPassApprover($pass, $stage)) fail('Approval email could not be sent', 502);
    reply(null, 'Approval email sent');
});

const VEHICLE_PASS_FIELDS = [
    'form_type', 'applicant_name', 'phone_number', 'email', 'nic_number',
    'vehicle_reg_number', 'vehicle_type', 'vehicle_model',
    'pass_type', 'start_date', 'end_date', 'destination', 'purpose', 'form_data'
];

function vehiclePassDto(array $row): array {
    $dto = dto($row, [], ['is_deleted']);
    unset($dto['approvalTokenHash'], $dto['approvalTokenExpiresAt']);
    if (!empty($row['form_data']) && is_string($row['form_data'])) {
        $decoded = json_decode($row['form_data'], true);
        if (is_array($decoded)) {
            $dto['formData'] = $decoded;
        }
    }
    return $dto;
}

// ── Public: Submit a Vehicle Pass Application ──────────────────────────────────
function createPassApplication(array $data, ?callable $sender = null): array {
    $faculty = trim((string)($data['faculty'] ?? ''));
    $department = trim((string)($data['dept'] ?? ''));
    $faculties = passFacultyMap();
    if (!isset($faculties[$faculty]) || !in_array($department, $faculties[$faculty], true)) fail('Select a valid faculty and department');

    $formType = trim((string)($data['formType'] ?? 'SUSL/GA/TD/03'));

    // Extract fields depending on form type
    if ($formType === 'SUSL/GA/TD/01') {
        // Form 01: Outstation Travel Gate Pass
        $name = trim((string)($data['name'] ?? $data['applicantName'] ?? ''));
        $phone = trim((string)($data['tel'] ?? $data['phoneNumber'] ?? ''));
        $regNo = strtoupper(trim((string)($data['vno'] ?? $data['vehicleRegNumber'] ?? 'OUTSTATION')));
        if ($regNo === '') $regNo = 'OUTSTATION';
        $vehicleType = trim((string)($data['vt'] ?? $data['vehicleType'] ?? 'CAR'));
        $destination = trim((string)($data['place'] ?? $data['destination'] ?? ''));
        $purpose = trim((string)($data['reason'] ?? $data['purpose'] ?? 'Official Outstation Travel'));
        $startDate = trim((string)($data['dep'] ?? $data['due'] ?? $data['startDate'] ?? date('Y-m-d')));
        $endDate = trim((string)($data['ret'] ?? $data['endDate'] ?? ''));
        $nic = trim((string)($data['nic'] ?? $data['nicNumber'] ?? ''));
        $email = trim((string)($data['email'] ?? ''));
        $passType = 'OUTSTATION';
    } else {
        // Form 03: Staff Vehicle Identification Application (Default)
        $formType = 'SUSL/GA/TD/03';
        $name = trim((string)($data['name'] ?? $data['applicantName'] ?? ''));
        $phone = trim((string)($data['mob'] ?? $data['phoneNumber'] ?? ''));
        $regNo = strtoupper(trim((string)($data['reg'] ?? $data['vehicleRegNumber'] ?? '')));
        $vehicleType = trim((string)($data['vtype'] ?? $data['vehicleType'] ?? 'CAR'));
        $nic = trim((string)($data['nic'] ?? $data['nicNumber'] ?? ''));
        $desig = trim((string)($data['desig'] ?? ''));
        $dept = trim((string)($data['dept'] ?? ''));
        $status = trim((string)($data['status'] ?? 'perm'));
        $purpose = "Staff Vehicle ID - " . ($dept ?: 'University') . ($desig ? " ($desig)" : "");
        $destination = $dept ?: 'University Premises';
        $startDate = trim((string)($data['d1'] ?? $data['startDate'] ?? date('Y-m-d')));
        $endDate = null;
        $email = trim((string)($data['email'] ?? ''));
        $passType = $status === 'temp' ? 'STAFF_TEMPORARY' : 'STAFF_PERMANENT';
    }

    if ($name === '') fail('Applicant name is required');
    if ($phone === '') fail('Phone number is required');
    if ($regNo === '') fail('Vehicle registration number is required');
    if ($startDate === '') $startDate = date('Y-m-d');

    // Generate unique human-readable Pass Code (e.g. VP-2026-X8Y9)
    $unique = false;
    $passCode = '';
    $prefix = ($formType === 'SUSL/GA/TD/01') ? 'VP-OUT-' : 'VP-STF-';
    for ($i = 0; $i < 5; $i++) {
        $candidate = $prefix . date('Y') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5));
        if (!row('SELECT id FROM vehicle_passes WHERE pass_code = ?', [$candidate])) {
            $passCode = $candidate;
            $unique = true;
            break;
        }
    }
    if (!$unique) {
        $passCode = $prefix . time();
    }

    $values = [
        'form_type' => $formType,
        'faculty' => $faculty,
        'department' => $department,
        'pass_code' => $passCode,
        'applicant_name' => $name,
        'phone_number' => $phone,
        'email' => $email ?: null,
        'nic_number' => $nic ?: null,
        'vehicle_reg_number' => $regNo,
        'vehicle_type' => $vehicleType ?: 'CAR',
        'vehicle_model' => $data['vehicleModel'] ?? $data['owner'] ?? null,
        'pass_type' => $passType,
        'start_date' => $startDate,
        'end_date' => $endDate ?: null,
        'destination' => $destination ?: null,
        'purpose' => $purpose,
        'form_data' => json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        'status' => 'PENDING_HOD',
        'created_at' => now(),
    ];

    $id = insertRow('vehicle_passes', $values);

    // Notify administrators of the new application
    try {
        notify($regNo, "New $formType pass application ($passCode) submitted by $name ($phone)", 'VEHICLE_PASS');
    } catch (Throwable $e) {
        error_log("Failed to create pass notification: " . $e->getMessage());
    }

    $created = byId('vehicle_passes', $id, true);
    $emailSent = emailPassApprover($created, 'HOD', $sender);
    return ['pass' => vehiclePassDto($created), 'emailSent' => $emailSent];
}

route('POST', '/api/vehicle-passes/apply', function () {
    rateLimit('pass-application', 10, 3600);
    $result = createPassApplication(body());
    reply($result['pass'], $result['emailSent'] ? 'Vehicle pass application submitted and Head of Department notified' : 'Vehicle pass application saved; Head of Department email is not configured or could not be sent', 201);
});

// ── Public: Check Application Status with both reference and phone ───────────────
route('GET', '/api/vehicle-passes/check/{code}', function ($p) {
    rateLimit('pass-status', 60, 60);
    $code = strtoupper(trim($p['code'] ?? ''));
    $phone = trim((string)($_GET['phone'] ?? ''));
    if ($code === '' || $phone === '') fail('Pass code and phone number are required');

    $pass = row('SELECT pass_code, form_type, status, rejection_reason, created_at FROM vehicle_passes WHERE is_deleted = 0 AND pass_code = ? AND phone_number = ? LIMIT 1', [$code, $phone]);
    if (!$pass) fail('Vehicle pass application not found', 404);

    reply(dto($pass));
});

// ── Admin/Controller: List all Vehicle Passes ──────────────────────────────────
route('GET', '/api/vehicle-passes', function () {
    requireRole('ADMIN', 'CONTROLLER');
    $status = $_GET['status'] ?? null;
    $type = $_GET['formType'] ?? null;

    $conditions = ['is_deleted = 0'];
    $params = [];

    if ($status && in_array(strtoupper($status), ['PENDING', 'PENDING_HOD', 'PENDING_DEAN', 'APPROVED', 'REJECTED'], true)) {
        $conditions[] = 'status = ?';
        $params[] = strtoupper($status);
    }

    if ($type) {
        $conditions[] = 'form_type = ?';
        $params[] = $type;
    }

    $where = $conditions ? ('WHERE ' . implode(' AND ', $conditions)) : '';
    $passes = rows("SELECT * FROM vehicle_passes $where ORDER BY id DESC", $params);

    reply(array_map('vehiclePassDto', $passes));
});

// ── Admin/Controller: Get single Vehicle Pass ──────────────────────────────────
route('GET', '/api/vehicle-passes/deleted', function () {
    requireRole('ADMIN');
    reply(array_map('vehiclePassDto', allRows('vehicle_passes', true)));
});
route('GET', '/api/vehicle-passes/{id}', function ($p) {
    requireRole('ADMIN', 'CONTROLLER');
    $id = (int)$p['id'];
    $pass = byId('vehicle_passes', $id);
    reply(vehiclePassDto($pass));
});

// ── Admin/Controller: Update Pass Status (Approve / Reject) ────────────────────
route('PATCH', '/api/vehicle-passes/{id}/status', function ($p) {
    $user = requireRole('ADMIN', 'CONTROLLER');
    $id = (int)$p['id'];
    $pass = byId('vehicle_passes', $id);

    $data = body();
    $status = strtoupper((string)requireField($data, 'status'));
    if (!in_array($status, ['APPROVED', 'REJECTED'], true)) {
        fail('Invalid status. Allowed: APPROVED, REJECTED');
    }
    if ($status === 'APPROVED' && !$pass['dean_approved_at']) fail('Dean approval is required before issuing this pass', 409);

    $updates = [
        'status' => $status,
        'approved_by' => $user['user_name'],
        'updated_at' => now(),
    ];

    if ($status === 'REJECTED' && !empty($data['rejectionReason'])) {
        $updates['rejection_reason'] = (string)$data['rejectionReason'];
    }
    if ($status === 'REJECTED') {
        $updates['approval_token_hash'] = null;
        $updates['approval_token_expires_at'] = null;
    }

    updateRow('vehicle_passes', $id, $updates);
    $updated = byId('vehicle_passes', $id);

    reply(vehiclePassDto($updated), "Vehicle pass status updated to $status");
});

route('PATCH', '/api/vehicle-passes/{id}/restore', function ($p) {
    requireRole('ADMIN'); $id = (int)$p['id']; $pass = byId('vehicle_passes', $id, true);
    if (!(int)$pass['is_deleted']) fail('Pass is not deleted', 409);
    updateRow('vehicle_passes', $id, ['is_deleted' => 0, 'deleted_by' => null, 'deleted_at' => null]);
    reply(vehiclePassDto(byId('vehicle_passes', $id)), 'Vehicle pass restored');
});
// ── Admin: Delete Pass ──────────────────────────────────────────────────────────
route('DELETE', '/api/vehicle-passes/{id}', function ($p) {
    $user = requireRole('ADMIN');
    $id = (int)$p['id'];
    byId('vehicle_passes', $id);
    updateRow('vehicle_passes', $id, ['is_deleted' => 1, 'deleted_by' => $user['user_name'], 'deleted_at' => now(), 'approval_token_hash' => null, 'approval_token_expires_at' => null]);
    reply(null, 'Vehicle pass application deleted');
});
