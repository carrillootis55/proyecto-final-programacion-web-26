<?php
// API REST CRUD para administración de usuarios.
// Acceso EXCLUSIVO para el rol 'admin' (requerirAdmin()).
// Nunca expone `password_hash`.
// Maneja los triggers de seguridad de MySQL (tr_usuarios_before_update y
// tr_usuarios_before_delete, SQLSTATE 45000) devolviendo HTTP 409 con mensaje claro.

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';

establecerCabeceras();

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!in_array($metodo, ['GET', 'POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    responder(['error' => 'Método no permitido.'], 405);
}

// Todos los endpoints de usuarios requieren rol 'admin'
requerirAdmin();

if ($metodo !== 'GET') {
    verificarCSRF();
}

try {
    $pdo = conectar();

    switch ($metodo) {

        // ============================================================
        // GET: Listar usuarios (o ?roles=1 para obtener catálogo de roles)
        // ============================================================
        case 'GET':
            if (isset($_GET['roles']) && $_GET['roles'] === '1') {
                $roles = $pdo->query('SELECT id_rol, nombre, descripcion FROM roles ORDER BY id_rol ASC')->fetchAll();
                foreach ($roles as &$r) {
                    $r['id_rol'] = (int) $r['id_rol'];
                }
                unset($r);
                responder($roles, 200);
            }

            if (isset($_GET['id'])) {
                $id = obtenerIdGet('id');
                $stmt = $pdo->prepare(
                    'SELECT u.id_usuario, u.nombre_usuario, u.correo, u.id_rol,
                            r.nombre AS nombre_rol, u.estado, u.fecha_registro
                       FROM usuarios u
                       JOIN roles r ON r.id_rol = u.id_rol
                      WHERE u.id_usuario = :id
                      LIMIT 1'
                );
                $stmt->execute(['id' => $id]);
                $u = $stmt->fetch();

                if (!$u) {
                    responder(['error' => 'Usuario no encontrado.'], 404);
                }

                $u['id_usuario'] = (int) $u['id_usuario'];
                $u['id_rol']     = (int) $u['id_rol'];
                responder($u, 200);
            }

            $stmt = $pdo->prepare(
                'SELECT u.id_usuario, u.nombre_usuario, u.correo, u.id_rol,
                        r.nombre AS nombre_rol, u.estado, u.fecha_registro
                   FROM usuarios u
                   JOIN roles r ON r.id_rol = u.id_rol
                  ORDER BY u.id_usuario ASC'
            );
            $stmt->execute();
            $usuarios = $stmt->fetchAll();

            foreach ($usuarios as &$u) {
                $u['id_usuario'] = (int) $u['id_usuario'];
                $u['id_rol']     = (int) $u['id_rol'];
            }
            unset($u);

            responder($usuarios, 200);
            break;

        // ============================================================
        // POST: Crear usuario (solo admin)
        // ============================================================
        case 'POST':
            $entrada = leerCuerpoJSON();

            $nombreUsuario = trim($entrada['nombre_usuario'] ?? '');
            $correo        = strtolower(trim($entrada['correo'] ?? ''));
            $password      = $entrada['password'] ?? '';
            $idRol         = isset($entrada['id_rol']) ? (int) $entrada['id_rol'] : 0;
            $estado        = strtoupper(trim($entrada['estado'] ?? 'ACTIVO'));

            if (
                !preg_match('/^[a-zA-Z0-9_.\-]{4,50}$/', $nombreUsuario) ||
                mb_strlen($correo) > 120 ||
                !filter_var($correo, FILTER_VALIDATE_EMAIL) ||
                (!is_string($password) || strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0")) ||
                $idRol <= 0 ||
                !in_array($estado, ['ACTIVO', 'INACTIVO'], true)
            ) {
                responder(['error' => 'Datos inválidos. Usuario (4-50 caracteres alfanuméricos), correo válido, contraseña (mín. 8 caracteres) y rol son obligatorios.'], 422);
            }

            // Verificar que el rol exista en `roles`
            $stmtRol = $pdo->prepare('SELECT id_rol FROM roles WHERE id_rol = :id LIMIT 1');
            $stmtRol->execute(['id' => $idRol]);
            if (!$stmtRol->fetch()) {
                responder(['error' => 'El rol seleccionado no existe.'], 422);
            }

            // Verificar duplicados
            $stmtDup = $pdo->prepare(
                'SELECT id_usuario FROM usuarios WHERE nombre_usuario = :u OR correo = :c LIMIT 1'
            );
            $stmtDup->execute(['u' => $nombreUsuario, 'c' => $correo]);
            if ($stmtDup->fetch()) {
                responder(['error' => 'Ya existe un usuario con ese nombre de usuario o correo electrónico.'], 409);
            }

            $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

            $stmt = $pdo->prepare(
                'INSERT INTO usuarios (nombre_usuario, correo, password_hash, id_rol, estado)
                 VALUES (:nombre_usuario, :correo, :password_hash, :id_rol, :estado)'
            );
            $stmt->execute([
                'nombre_usuario' => $nombreUsuario,
                'correo'         => $correo,
                'password_hash'  => $hash,
                'id_rol'         => $idRol,
                'estado'         => $estado
            ]);

            $nuevoId = (int) $pdo->lastInsertId();
            $stmtGet = $pdo->prepare(
                'SELECT u.id_usuario, u.nombre_usuario, u.correo, u.id_rol,
                        r.nombre AS nombre_rol, u.estado, u.fecha_registro
                   FROM usuarios u
                   JOIN roles r ON r.id_rol = u.id_rol
                  WHERE u.id_usuario = :id'
            );
            $stmtGet->execute(['id' => $nuevoId]);
            $creado = $stmtGet->fetch();
            $creado['id_usuario'] = (int) $creado['id_usuario'];
            $creado['id_rol']     = (int) $creado['id_rol'];

            responder($creado, 201);
            break;

        // ============================================================
        // PUT: Actualizar usuario (rol, estado, correo, o contraseña opcional)
        // ============================================================
        case 'PUT':
            $id = obtenerIdGet('id');
            $entrada = leerCuerpoJSON();

            $stmtExiste = $pdo->prepare('SELECT * FROM usuarios WHERE id_usuario = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            $actual = $stmtExiste->fetch();
            if (!$actual) {
                responder(['error' => 'Usuario no encontrado.'], 404);
            }

            $nombreUsuario = trim($entrada['nombre_usuario'] ?? $actual['nombre_usuario']);
            $correo = strtolower(trim($entrada['correo'] ?? $actual['correo']));
            $idRol  = isset($entrada['id_rol']) ? (int) $entrada['id_rol'] : (int) $actual['id_rol'];
            $estado = strtoupper(trim($entrada['estado'] ?? $actual['estado']));
            $password = $entrada['password'] ?? '';

            if (
                !preg_match('/^[a-zA-Z0-9_.\-]{4,50}$/', $nombreUsuario) ||
                mb_strlen($correo) > 120 ||
                !filter_var($correo, FILTER_VALIDATE_EMAIL) ||
                $idRol <= 0 ||
                !in_array($estado, ['ACTIVO', 'INACTIVO'], true)
            ) {
                responder(['error' => 'Datos inválidos para actualizar el usuario.'], 422);
            }

            if (!is_string($password) || ($password !== '' && (strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0")))) {
                responder(['error' => 'Si cambias la contraseña, debe tener al menos 8 caracteres.'], 422);
            }

            $stmtRol = $pdo->prepare('SELECT id_rol FROM roles WHERE id_rol = :id LIMIT 1');
            $stmtRol->execute(['id' => $idRol]);
            if (!$stmtRol->fetch()) {
                responder(['error' => 'El rol seleccionado no existe.'], 422);
            }

            $stmtDup = $pdo->prepare('SELECT id_usuario FROM usuarios WHERE (correo = :c OR nombre_usuario = :u) AND id_usuario <> :id LIMIT 1');
            $stmtDup->execute(['c' => $correo, 'u' => $nombreUsuario, 'id' => $id]);
            if ($stmtDup->fetch()) {
                responder(['error' => 'Ese correo ya está en uso por otro usuario.'], 409);
            }

            try {
                if ($password !== '') {
                    $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
                    $stmt = $pdo->prepare(
                        'UPDATE usuarios
                            SET nombre_usuario = :nombre_usuario, correo = :correo, id_rol = :id_rol, estado = :estado, password_hash = :hash
                          WHERE id_usuario = :id'
                    );
                    $stmt->execute([
                        'nombre_usuario' => $nombreUsuario,
                        'correo' => $correo,
                        'id_rol' => $idRol,
                        'estado' => $estado,
                        'hash'   => $hash,
                        'id'     => $id
                    ]);
                } else {
                    $stmt = $pdo->prepare(
                        'UPDATE usuarios
                            SET nombre_usuario = :nombre_usuario, correo = :correo, id_rol = :id_rol, estado = :estado
                          WHERE id_usuario = :id'
                    );
                    $stmt->execute([
                        'nombre_usuario' => $nombreUsuario,
                        'correo' => $correo,
                        'id_rol' => $idRol,
                        'estado' => $estado,
                        'id'     => $id
                    ]);
                }
            } catch (PDOException $e) {
                // Captura del trigger tr_usuarios_before_update (SQLSTATE 45000)
                if ($e->getCode() === '45000') {
                    responder(['error' => 'No se puede desactivar ni quitar el rol al último administrador activo.'], 409);
                }
                throw $e;
            }

            $stmtGet = $pdo->prepare(
                'SELECT u.id_usuario, u.nombre_usuario, u.correo, u.id_rol,
                        r.nombre AS nombre_rol, u.estado, u.fecha_registro
                   FROM usuarios u
                   JOIN roles r ON r.id_rol = u.id_rol
                  WHERE u.id_usuario = :id'
            );
            $stmtGet->execute(['id' => $id]);
            $actualizado = $stmtGet->fetch();
            $actualizado['id_usuario'] = (int) $actualizado['id_usuario'];
            $actualizado['id_rol']     = (int) $actualizado['id_rol'];

            responder($actualizado, 200);
            break;

        // ============================================================
        // DELETE: Eliminar usuario (protegido por trigger si es último admin)
        // ============================================================
        case 'DELETE':
            $id = obtenerIdGet('id');

            if ($id === obtenerIdUsuarioSesion()) {
                responder(['error' => 'No puedes eliminar tu propia cuenta mientras tienes la sesión iniciada.'], 409);
            }

            $stmtExiste = $pdo->prepare('SELECT id_usuario FROM usuarios WHERE id_usuario = :id LIMIT 1');
            $stmtExiste->execute(['id' => $id]);
            if (!$stmtExiste->fetch()) {
                responder(['error' => 'Usuario no encontrado.'], 404);
            }

            try {
                $stmt = $pdo->prepare('DELETE FROM usuarios WHERE id_usuario = :id');
                $stmt->execute(['id' => $id]);
            } catch (PDOException $e) {
                if ($e->getCode() === '45000') {
                    responder(['error' => 'No se puede eliminar al último administrador activo del sistema.'], 409);
                }
                if ($e->getCode() === '23000') {
                    responder(['error' => 'No se puede eliminar el usuario porque tiene registros relacionados.'], 409);
                }
                throw $e;
            }

            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {
    error_log('[usuarios.php] ' . $e->getMessage());
    responder(['error' => 'Error interno del servidor.'], 500);
}

