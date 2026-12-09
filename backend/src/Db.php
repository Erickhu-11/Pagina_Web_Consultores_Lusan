<?php
declare(strict_types=1);

/**
 * Acceso a MySQL con PDO. Todas las consultas usan parámetros preparados.
 */
final class Db
{
    private static ?PDO $pdo = null;

    public static function connect(array $cfg): void
    {
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            $cfg['host'],
            (int)($cfg['port'] ?? 3306),
            $cfg['name']
        );
        self::$pdo = new PDO($dsn, $cfg['user'], $cfg['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        // Fechas en UTC, igual que CURRENT_TIMESTAMP de SQLite en la versión anterior
        self::$pdo->exec("SET time_zone = '+00:00'");
    }

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            throw new RuntimeException('Base de datos no conectada');
        }
        return self::$pdo;
    }

    public static function run(string $sql, array $params = []): PDOStatement
    {
        $stmt = self::pdo()->prepare($sql);
        $i = 1;
        foreach ($params as $value) {
            if (is_bool($value)) {
                $stmt->bindValue($i, $value ? 1 : 0, PDO::PARAM_INT);
            } elseif (is_int($value)) {
                $stmt->bindValue($i, $value, PDO::PARAM_INT);
            } elseif ($value === null) {
                $stmt->bindValue($i, null, PDO::PARAM_NULL);
            } elseif (is_float($value)) {
                $stmt->bindValue($i, (string)$value, PDO::PARAM_STR);
            } elseif (is_array($value)) {
                $stmt->bindValue($i, json_encode($value, JSON_UNESCAPED_UNICODE), PDO::PARAM_STR);
            } else {
                $stmt->bindValue($i, (string)$value, PDO::PARAM_STR);
            }
            $i++;
        }
        $stmt->execute();
        return $stmt;
    }

    public static function all(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll();
    }

    public static function one(string $sql, array $params = []): ?array
    {
        $row = self::run($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    public static function value(string $sql, array $params = [])
    {
        $v = self::run($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    public static function lastId(): int
    {
        return (int)self::pdo()->lastInsertId();
    }

    public static function transaction(callable $fn)
    {
        $pdo = self::pdo();
        $pdo->beginTransaction();
        try {
            $result = $fn();
            $pdo->commit();
            return $result;
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }
}

/** UUID v4, equivalente a crypto.randomUUID() de Node. */
function uuid4(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

/** Fecha y hora actual en UTC con el formato de SQLite: YYYY-MM-DD HH:MM:SS */
function now_utc(): string
{
    return gmdate('Y-m-d H:i:s');
}
