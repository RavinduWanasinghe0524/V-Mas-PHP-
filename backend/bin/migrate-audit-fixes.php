<?php
declare(strict_types=1);

require __DIR__ . '/../src/Core.php';
loadEnv(__DIR__ . '/../.env');
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }

try {
    $database = db();
    foreach (['users' => [
        'token_version' => 'INT UNSIGNED NOT NULL DEFAULT 0',
    ], 'vehicle_passes' => [
        'is_deleted' => 'BOOLEAN NOT NULL DEFAULT FALSE',
        'deleted_by' => 'VARCHAR(100) NULL',
        'deleted_at' => 'DATETIME NULL',
    ]] as $table => $columns) {
        foreach ($columns as $name => $definition) {
            $exists = scalar('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$table, $name]);
            if (!$exists) $database->exec("ALTER TABLE `$table` ADD COLUMN `$name` $definition");
        }
    }
    $database->exec('CREATE TABLE IF NOT EXISTS request_limits (limit_key CHAR(64) PRIMARY KEY, hits INT UNSIGNED NOT NULL DEFAULT 0, expires_at DATETIME NOT NULL, INDEX idx_request_limits_expiry (expires_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $database->exec("CREATE TABLE IF NOT EXISTS pass_approvers (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, stage VARCHAR(8) NOT NULL, faculty VARCHAR(100) NOT NULL, department VARCHAR(150) NOT NULL DEFAULT '', email VARCHAR(255) NOT NULL, is_deleted BOOLEAN NOT NULL DEFAULT FALSE, created_by VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, updated_by VARCHAR(255) NULL, updated_at DATETIME NULL, deleted_by VARCHAR(255) NULL, deleted_at DATETIME NULL, UNIQUE KEY uq_pass_approver (stage, faculty, department)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $database->exec("CREATE TABLE IF NOT EXISTS pass_approver_audits (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, approver_id BIGINT UNSIGNED NOT NULL, action VARCHAR(16) NOT NULL, old_email VARCHAR(255) NULL, new_email VARCHAR(255) NULL, changed_by VARCHAR(255) NOT NULL, changed_at DATETIME NOT NULL, INDEX idx_approver_audit (approver_id, id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $database->exec("CREATE TABLE IF NOT EXISTS pass_faculties (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL UNIQUE, is_deleted BOOLEAN NOT NULL DEFAULT FALSE, created_by VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, deleted_by VARCHAR(255) NULL, deleted_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $database->exec("CREATE TABLE IF NOT EXISTS pass_departments (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, faculty_id BIGINT UNSIGNED NOT NULL, name VARCHAR(150) NOT NULL, is_deleted BOOLEAN NOT NULL DEFAULT FALSE, created_by VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, deleted_by VARCHAR(255) NULL, deleted_at DATETIME NULL, UNIQUE KEY uq_pass_department (faculty_id, name), INDEX idx_pass_department_faculty (faculty_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    require_once __DIR__ . '/../src/PassFaculties.php';
    foreach (PASS_FACULTIES as $faculty => $departments) {
        query('INSERT IGNORE INTO pass_faculties (name, created_by, created_at) VALUES (?, ?, ?)', [$faculty, 'migration', now()]);
        $facultyId = scalar('SELECT id FROM pass_faculties WHERE name = ?', [$faculty]);
        foreach ($departments as $department) query('INSERT IGNORE INTO pass_departments (faculty_id, name, created_by, created_at) VALUES (?, ?, ?, ?)', [$facultyId, $department, 'migration', now()]);
    }
    foreach (['HOD' => 'PASS_HOD_EMAILS_JSON', 'DEAN' => 'PASS_DEAN_EMAILS_JSON'] as $stage => $key) {
        $addresses = json_decode((string)envv($key, '{}'), true);
        if (!is_array($addresses)) continue;
        foreach ($addresses as $label => $email) {
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) continue;
            [$faculty, $department] = $stage === 'HOD' ? array_pad(explode('|', $label, 2), 2, '') : [$label, ''];
            query('INSERT IGNORE INTO pass_approvers (stage, faculty, department, email, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$stage, $faculty, $department, $email, 'migration', now()]);
        }
    }
    echo "Audit migrations applied. Run check-existing-db.php to verify.\n";
} catch (Throwable $error) {
    fwrite(STDERR, 'Migration failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}
