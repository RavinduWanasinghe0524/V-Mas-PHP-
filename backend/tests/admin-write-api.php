<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit(1);
require __DIR__ . '/../src/Core.php';
loadEnv(__DIR__ . '/../.env');
$database = (string)envv('DB_NAME', '');
if (!preg_match('/^vmas_codex_audit_[a-z0-9]+$/', $database)) {
    throw new RuntimeException('Admin write test requires an isolated vmas_codex_audit_* database');
}
$base = rtrim($argv[1] ?? 'http://127.0.0.1:8010', '/');
$token = '';
$checked = 0;
function api(string $method, string $path, ?array $data = null, int $expected = 200): array {
    global $base, $token, $checked;
    $handle = curl_init($base . $path);
    $headers = ['Content-Type: application/json'];
    if ($token !== '') $headers[] = 'Authorization: Bearer ' . $token;
    curl_setopt_array($handle, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 10]);
    if ($data !== null) curl_setopt($handle, CURLOPT_POSTFIELDS, json_encode($data));
    $raw = curl_exec($handle);
    $status = curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $error = curl_error($handle);
    curl_close($handle);
    $result = is_string($raw) ? json_decode($raw, true) : null;
    if ($status !== $expected || !is_array($result) || ($result['success'] ?? null) !== ($expected < 400)) {
        throw new RuntimeException("$method $path expected $expected, got $status: $error " . substr((string)$raw, 0, 400));
    }
    $checked++;
    return $result['data'] ?? [];
}
function equal(mixed $actual, mixed $expected, string $label): void {
    if ($actual !== $expected) throw new RuntimeException("$label: expected " . var_export($expected, true) . ', got ' . var_export($actual, true));
}

api('GET', '/api/health');
$login = api('POST', '/api/auth/login', ['userName' => 'auditadmin_' . $database, 'password' => 'AuditOnly#2026']);
$token = $login['token'];
$users = api('GET', '/api/users');
equal(count($users), 1, 'Isolated database user count');

$driver = api('POST', '/api/users', ['userName' => 'auditdriver', 'email' => 'auditdriver@example.invalid', 'password' => 'AuditOnly#2026', 'role' => 'DRIVER'], 201);
$controller = api('POST', '/api/users', ['userName' => 'auditcontroller', 'email' => 'auditcontroller@example.invalid', 'password' => 'AuditOnly#2026', 'role' => 'CONTROLLER'], 201);
$uid = (int)$driver['id'];
equal($driver['role'], 'DRIVER', 'Created user role');
$driver = api('PUT', "/api/users/$uid", ['phoneNumber' => '1234567890']);
equal($driver['phoneNumber'], '1234567890', 'Edited user phone');
equal(api('PATCH', "/api/users/$uid/reject")['accountStatus'], 'INACTIVE', 'Rejected user');
equal(api('PATCH', "/api/users/$uid/approve")['accountStatus'], 'ACTIVE', 'Approved user');

$vehicle = api('POST', '/api/vehicles', ['registrationNo' => 'AUDIT-VEH-1', 'manufacturer' => 'Test', 'model' => 'Car', 'status' => 'SERVICE', 'fuelType' => 'DIESEL', 'currentMileageKm' => 50], 201);
$vid = (int)$vehicle['id'];
equal($vehicle['status'], 'SERVICE', 'Created vehicle status');
$vehicle = api('PUT', "/api/vehicles/$vid", ['status' => 'AVAILABLE', 'model' => 'Car Updated']);
equal($vehicle['status'], 'AVAILABLE', 'Edited vehicle status');
equal(api('PATCH', "/api/vehicles/$vid/assign-driver", ['driverUsername' => 'auditdriver'])['driverUsername'], 'auditdriver', 'Assigned driver');
$otherVehicle = api('POST', '/api/vehicles', ['registrationNo' => 'AUDIT-VEH-OTHER', 'manufacturer' => 'Test', 'model' => 'Other'], 201);
api('POST', '/api/vehicles/bulk-mileage', [['id' => $vid, 'currentMileageKm' => 100]]);
equal((int)api('GET', "/api/vehicles/$vid")['currentMileageKm'], 100, 'Bulk mileage');

$service = api('POST', '/api/services', ['vehicleRegNumber' => 'AUDIT-VEH-1', 'serviceType' => 'TIRE_ROTATION', 'serviceDate' => date('Y-m-d'), 'currentMileageKm' => 110, 'serviceCost' => 1000], 201);
$sid = (int)$service['id'];
equal($service['status'], 'APPROVED', 'Created service status');
$service = api('PUT', "/api/services/$sid", ['serviceCost' => 1200]);
equal((float)$service['serviceCost'], 1200.0, 'Edited service cost');
equal(count(api('GET', "/api/services/$sid/history")), 1, 'Service edit history');
equal(count(api('POST', '/api/services/filter', ['vehicleRegNumber' => 'AUDIT-VEH-1'])), 1, 'Service filter');
api('DELETE', "/api/services/$sid");
equal(count(api('GET', '/api/services/deleted')), 1, 'Deleted service list');
equal(api('PATCH', "/api/services/$sid/restore")['deleted'], false, 'Restored service');

$fuel = api('POST', '/api/fuel/controller/add', ['vehicleRegNumber' => 'AUDIT-VEH-1', 'fuelType' => 'Diesel', 'liters' => 10, 'costPerLiter' => 100, 'mileage' => 120, 'date' => date('Y-m-d')], 201);
$fid = (int)$fuel['id'];
equal((float)$fuel['totalCost'], 1000.0, 'Fuel total');
equal((float)api('PUT', "/api/fuel/controller/$fid", ['liters' => 11])['totalCost'], 1100.0, 'Edited fuel total');
equal((float)api('PUT', "/api/fuel/controller/$fid", ['totalCost' => 1])['totalCost'], 1100.0, 'Forged fuel total ignored');
api('PUT', "/api/fuel/controller/$fid", ['liters' => -1], 400);
equal(count(api('GET', '/api/fuel/all?page=2')), 0, 'Empty second fuel page');
equal(api('PATCH', "/api/fuel/controller/$fid/reject")['status'], 'REJECTED', 'Rejected fuel');
equal(api('PATCH', "/api/fuel/controller/$fid/approve")['status'], 'APPROVED', 'Approved fuel');
api('DELETE', "/api/fuel/controller/$fid");
equal(count(api('GET', '/api/fuel/controller/deleted')), 1, 'Deleted fuel list');
equal(api('PATCH', "/api/fuel/controller/restore/$fid")['isDeleted'], false, 'Restored fuel');

$trip = api('POST', '/api/trips', ['driverUsername' => 'auditdriver', 'vehicleRegNumber' => 'AUDIT-VEH-1', 'destination' => 'Audit destination', 'scheduledDate' => date('Y-m-d')], 201);
$tid = (int)$trip['id'];
equal($trip['status'], 'ASSIGNED', 'Created trip');
equal(api('PUT', "/api/trips/$tid", ['destination' => 'Updated destination'])['destination'], 'Updated destination', 'Edited trip');
$secondTrip = api('POST', '/api/trips', ['driverUsername' => 'auditdriver', 'vehicleRegNumber' => 'AUDIT-VEH-1', 'destination' => 'Second destination', 'scheduledDate' => date('Y-m-d')], 201);
$driverLogin = api('POST', '/api/auth/login', ['userName' => 'auditdriver', 'password' => 'AuditOnly#2026']);
$adminToken = $token;
$token = $driverLogin['token'];
equal(count(api('GET', '/api/trips/my')), 2, 'Driver trip list');
equal(api('GET', '/api/vehicles/my-vehicle')['registrationNo'], 'AUDIT-VEH-1', 'Driver assigned vehicle');
equal(count(api('GET', '/api/vehicles')), 1, 'Driver vehicle list is scoped');
api('GET', '/api/vehicles/' . $otherVehicle['id'], null, 403);
api('GET', '/api/vehicles/registration/AUDIT-VEH-OTHER', null, 403);
api('GET', '/api/vehicles/' . $otherVehicle['id'] . '/document/registration', null, 403);
api('GET', '/api/users', null, 403);
api('GET', '/api/fuel/all', null, 403);
api('GET', '/api/vehicle-passes', null, 403);
api('GET', '/api/fuel/my-logs');
api('GET', '/api/services');
api('GET', '/api/users/me');
api('POST', '/api/vehicles', ['registrationNo' => 'DRIVER-FORBIDDEN'], 403);
api('POST', '/api/trips', ['driverUsername' => 'auditdriver'], 403);
api('PUT', "/api/users/$uid", ['role' => 'ADMIN'], 403);
$driverFuel = api('POST', '/api/fuel/add', ['vehicleRegNumber' => 'AUDIT-VEH-1', 'fuelType' => 'Diesel', 'liters' => 5, 'costPerLiter' => 100, 'mileage' => 130, 'date' => date('Y-m-d')], 201);
equal($driverFuel['status'], 'PENDING', 'Driver fuel awaits approval');
equal(api('PUT', '/api/fuel/my-logs/' . $driverFuel['id'], ['liters' => 6])['status'], 'PENDING', 'Driver fuel edit');
$driverService = api('POST', '/api/services', ['vehicleRegNumber' => 'AUDIT-VEH-1', 'serviceType' => 'TIRE_ROTATION', 'serviceDate' => date('Y-m-d'), 'currentMileageKm' => 140, 'serviceCost' => 100], 201);
equal($driverService['status'], 'PENDING', 'Driver service awaits approval');
equal(api('PUT', '/api/services/' . $driverService['id'], ['description' => 'Driver correction'])['status'], 'PENDING', 'Driver service edit');
equal(api('PATCH', "/api/trips/$tid/start")['status'], 'STARTED', 'Started trip');
api('PATCH', '/api/trips/' . $secondTrip['id'] . '/start', null, 400);
equal(api('PATCH', "/api/trips/$tid/complete")['status'], 'COMPLETED', 'Completed trip');
$token = $adminToken;
$controllerLogin = api('POST', '/api/auth/login', ['userName' => 'auditcontroller', 'password' => 'AuditOnly#2026']);
$token = $controllerLogin['token'];
api('GET', '/api/users');
api('GET', '/api/vehicles');
api('GET', '/api/trips');
api('GET', '/api/services');
api('GET', '/api/fuel/all');
api('GET', '/api/vehicle-passes');
api('GET', '/api/vehicle-passes/approvers', null, 403);
api('POST', '/api/vehicle-passes/faculty-directory', ['name' => 'Forbidden Faculty'], 403);
api('POST', '/api/users', ['userName' => 'illegaladmin', 'email' => 'illegaladmin@example.invalid', 'password' => 'AuditOnly#2026', 'role' => 'ADMIN'], 403);
api('PUT', '/api/users/1', ['role' => 'DRIVER'], 403);
api('PATCH', '/api/users/1/reject', null, 403);
api('DELETE', '/api/vehicle-passes/999999', null, 403);
$controllerFuel = api('POST', '/api/fuel/controller/add', ['vehicleRegNumber' => 'AUDIT-VEH-1', 'fuelType' => 'Diesel', 'liters' => 5, 'costPerLiter' => 100, 'mileage' => 150, 'date' => date('Y-m-d')], 201);
equal($controllerFuel['status'], 'APPROVED', 'Controller fuel entry');
equal(api('PATCH', '/api/fuel/controller/' . $driverFuel['id'] . '/approve')['status'], 'APPROVED', 'Controller approves driver fuel');
equal(api('PATCH', '/api/services/' . $driverService['id'] . '/approve')['status'], 'APPROVED', 'Controller approves driver service');
$token = $driverLogin['token'];
api('PUT', '/api/fuel/my-logs/' . $driverFuel['id'], ['liters' => 1], 403);
api('PUT', '/api/services/' . $driverService['id'], ['serviceCost' => 1], 403);
api('POST', '/api/services/' . $driverService['id'] . '/attachment', [], 403);
$token = $controllerLogin['token'];
$token = $adminToken;
api('DELETE', "/api/trips/$tid/delete");
equal(count(api('GET', '/api/trips/deleted')), 1, 'Deleted trip list');
equal(api('PATCH', "/api/trips/$tid/restore")['deleted'], false, 'Restored trip');

$pass = api('POST', '/api/vehicle-passes/apply', ['formType' => 'SUSL/GA/TD/03', 'faculty' => 'Computing', 'dept' => 'Software Engineering', 'name' => 'API Pass Test', 'mob' => '0000000000', 'reg' => 'AUDIT-PASS-VEH', 'd1' => date('Y-m-d')], 201);
$pid = (int)$pass['id'];
equal($pass['status'], 'PENDING_HOD', 'New pass status');
equal(count(api('GET', '/api/vehicle-passes')), 1, 'Pass list');
api('PATCH', "/api/vehicle-passes/$pid/status", ['status' => 'APPROVED'], 409);
equal(api('PATCH', "/api/vehicle-passes/$pid/status", ['status' => 'REJECTED'])['status'], 'REJECTED', 'Admin pass rejection');
api('DELETE', "/api/vehicle-passes/$pid");
equal(count(api('GET', '/api/vehicle-passes')), 0, 'Pass deletion');
equal(count(api('GET', '/api/vehicle-passes/deleted')), 1, 'Deleted pass retained');
api('GET', '/api/vehicle-passes/check/' . $pass['passCode'] . '?phone=0000000000', null, 404);
api('GET', "/api/vehicle-passes/$pid", null, 404);
equal(api('PATCH', "/api/vehicle-passes/$pid/restore")['isDeleted'], false, 'Pass restored');
equal(count(api('GET', '/api/vehicle-passes')), 1, 'Restored pass listed');

$approver = api('POST', '/api/vehicle-passes/approvers', ['stage' => 'HOD', 'faculty' => 'Computing', 'department' => 'Software Engineering', 'email' => 'first@example.invalid'], 201);
$approverId = (int)$approver['id'];
equal($approver['email'], 'first@example.invalid', 'Approver address added');
api('POST', '/api/vehicle-passes/approvers', ['stage' => 'HOD', 'faculty' => 'Computing', 'department' => 'Software Engineering', 'email' => 'duplicate@example.invalid'], 409);
equal(api('PUT', "/api/vehicle-passes/approvers/$approverId", ['email' => 'second@example.invalid'])['email'], 'second@example.invalid', 'Approver address edited');
equal(count(api('GET', "/api/vehicle-passes/approvers/$approverId/history")), 2, 'Approver edit history');
api('DELETE', "/api/vehicle-passes/approvers/$approverId");
equal(count(api('GET', '/api/vehicle-passes/approvers?deleted=1')), 1, 'Deleted approver retained');
equal(api('PATCH', "/api/vehicle-passes/approvers/$approverId/restore")['email'], 'second@example.invalid', 'Approver restored');
equal(count(api('GET', "/api/vehicle-passes/approvers/$approverId/history")), 4, 'Approver deletion and restoration history');
$faculty = api('POST', '/api/vehicle-passes/faculty-directory', ['name' => 'Audit Faculty'], 201);
$facultyId = (int)$faculty['id'];
$department = api('POST', '/api/vehicle-passes/department-directory', ['facultyId' => $facultyId, 'name' => 'Audit Department'], 201);
$departmentId = (int)$department['id'];
equal(api('GET', '/api/vehicle-passes/faculties')['Audit Faculty'], ['Audit Department'], 'New faculty appears in pass form');
equal(api('POST', '/api/vehicle-passes/apply', ['faculty' => 'Audit Faculty', 'dept' => 'Audit Department', 'name' => 'Dynamic Faculty Test', 'mob' => '0000000000', 'reg' => 'DYNAMIC-FACULTY', 'd1' => date('Y-m-d')], 201)['faculty'], 'Audit Faculty', 'Public application accepts new faculty');
api('DELETE', "/api/vehicle-passes/department-directory/$departmentId");
equal(count(api('GET', '/api/vehicle-passes/department-directory?deleted=1')), 1, 'Deleted department retained');
equal(array_key_exists('Audit Faculty', api('GET', '/api/vehicle-passes/faculties')), false, 'Deleted department is hidden from pass form');
api('PATCH', "/api/vehicle-passes/department-directory/$departmentId/restore");
api('DELETE', "/api/vehicle-passes/faculty-directory/$facultyId");
equal(count(api('GET', '/api/vehicle-passes/faculty-directory?deleted=1')), 1, 'Deleted faculty retained');
equal(array_key_exists('Audit Faculty', api('GET', '/api/vehicle-passes/faculties')), false, 'Deleted faculty is hidden from pass form');
api('PATCH', "/api/vehicle-passes/faculty-directory/$facultyId/restore");
equal(api('GET', '/api/vehicle-passes/faculties')['Audit Faculty'], ['Audit Department'], 'Restored faculty appears in pass form');

api('DELETE', "/api/vehicles/$vid");
equal(count(api('GET', '/api/vehicles/deleted')), 1, 'Deleted vehicle list');
equal(api('PATCH', "/api/vehicles/$vid/restore")['deleted'], false, 'Restored vehicle');
api('DELETE', "/api/users/$uid");
equal(count(api('GET', '/api/users/deleted')), 1, 'Deleted user list');
equal(api('PATCH', "/api/users/$uid/restore")['deleted'], false, 'Restored user');

api('POST', '/api/auth/logout');
api('GET', '/api/users/me', null, 401);
$token = api('POST', '/api/auth/login', ['userName' => 'auditadmin_' . $database, 'password' => 'AuditOnly#2026'])['token'];
api('PUT', '/api/users/me/password', ['currentPassword' => 'AuditOnly#2026', 'newPassword' => 'ChangedOnly#2026', 'confirmPassword' => 'ChangedOnly#2026']);
api('GET', '/api/users/me', null, 401);
$token = api('POST', '/api/auth/login', ['userName' => 'auditadmin_' . $database, 'password' => 'ChangedOnly#2026'])['token'];
api('GET', '/api/users/me');
for ($attempt = 0; $attempt < 10; $attempt++) api('POST', '/api/auth/forgot-password', ['email' => 'missing@example.invalid']);
api('POST', '/api/auth/forgot-password', ['email' => 'missing@example.invalid'], 429);

echo "$checked isolated Admin, Controller, and Driver API operations passed.\n";
