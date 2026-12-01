<?php
// api/auth.php reescrito para autenticar contra
// la tabla `usuarios` de MySQL mediante PDO, utilizando password_verify() con
// hashes bcrypt. Elimina las credenciales fijas 'admin/admin123'.
// Implementa inicio de sesión, cierre de sesión, verificación de sesión y
// consulta del token CSRF para el frontend.
//
// Columnas reales de la tabla `usuarios`:
//   id_usuario, nombre_usuario, correo, password_hash, id_rol, estado (ENUM ACTIVO/INACTIVO)
//
// Roles reales (tabla `roles`, campo `nombre`):
//   1 = admin | 2 = gestor_catalogo | 3 = gestor_contenido

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';

establecerCabeceras();

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// ============================================================
// GET: Verificar estado de sesión activa + entregar token CSRF
// ============================================================
if ($metodo === 'GET') {
    iniciarSesionSegura();

    if (estaAutenticado()) {
        responder([
            'autenticado'  => true,
            'usuario'      => $_SESSION['hv_nombre_usuario'] ?? '',
            'rol'          => $_SESSION['hv_rol'] ?? '',
            'id_usuario'   => $_SESSION['hv_id_usuario'] ?? null,
            'csrf_token'   => obtenerTokenCSRF()
        ], 200);
    } else {
        responder([
            'autenticado' => false,
            'csrf_token'  => obtenerTokenCSRF()
        ], 401);
    }
}

// ============================================================
// POST: Login o Logout
// ============================================================
if ($metodo === 'POST') {
    $entrada = leerCuerpoJSON();
    $accion  = trim($entrada['action'] ?? 'login');

    // ----------------------------------------------------------
    // ACCIÓN: login
    // ----------------------------------------------------------
    if ($accion === 'login') {
        $usuario  = trim($entrada['usuario']  ?? '');
        $password = $entrada['password'] ?? '';
        if (!is_string($password) || strlen($password) > 72 || str_contains($password, "\0")) responder(['error'=>'Contraseña inválida.'], 422);

        if ($usuario === '' || $password === '') {
            responder(['error' => 'Debes ingresar el usuario y la contraseña.'], 422);
        }

        try {
            $pdo = conectar();

            // Buscar usuario por nombre_usuario O correo, que esté ACTIVO
            $stmt = $pdo->prepare(
                'SELECT u.id_usuario,
                        u.nombre_usuario,
                        u.correo,
                        u.password_hash,
                        u.estado,
                        r.nombre AS nombre_rol
                   FROM usuarios u
                   JOIN roles r ON r.id_rol = u.id_rol
                  WHERE (u.nombre_usuario = :usuario OR u.correo = :correo)
                  LIMIT 1'
            );
            $stmt->execute([
                'usuario' => $usuario,
                'correo'  => $usuario
            ]);
            $registro = $stmt->fetch();

            // Verificar que el usuario existe
            if (!$registro) {
                // Tiempo constante para evitar enumeración de usuarios
                password_verify('dummy', '$2y$12$dummyhashparatiempoConstante00000000000000000000000');
                responder(['error' => 'Usuario o contraseña incorrectos.'], 401);
            }

            // Verificar estado
            if ($registro['estado'] !== 'ACTIVO') {
                responder(['error' => 'Tu cuenta está inactiva. Contacta al administrador.'], 401);
            }

            // Verificar contraseña con bcrypt
            if (!password_verify($password, $registro['password_hash'])) {
                responder(['error' => 'Usuario o contraseña incorrectos.'], 401);
            }

            // Regenerar ID de sesión para prevenir session fixation
            iniciarSesionSegura();
            session_regenerate_id(true);
            unset($_SESSION['csrf_token']);

            // Almacenar datos de sesión
            $_SESSION['hv_autenticado']    = true;
            $_SESSION['hv_id_usuario']     = (int) $registro['id_usuario'];
            $_SESSION['hv_nombre_usuario'] = $registro['nombre_usuario'];
            $_SESSION['hv_rol']            = $registro['nombre_rol'];
            $_SESSION['hv_hora_login']     = date('Y-m-d H:i:s');

            responder([
                'exito'      => true,
                'mensaje'    => 'Inicio de sesión exitoso.',
                'usuario'    => $registro['nombre_usuario'],
                'rol'        => $registro['nombre_rol'],
                'csrf_token' => obtenerTokenCSRF()
            ], 200);

        } catch (PDOException $e) {
            error_log('[auth.php login] ' . $e->getMessage());
            responder(['error' => 'Error interno del servidor. Intenta de nuevo.'], 500);
        }
    }

    // ----------------------------------------------------------
    // ACCIÓN: logout
    // ----------------------------------------------------------
    elseif ($accion === 'logout') {
        iniciarSesionSegura();
        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }
        session_destroy();

        responder([
            'exito'   => true,
            'mensaje' => 'Sesión cerrada correctamente.'
        ], 200);
    }

    // ----------------------------------------------------------
    // ACCIÓN: csrf (obtener token sin verificar sesión)
    // ----------------------------------------------------------
    elseif ($accion === 'csrf') {
        responder(['csrf_token' => obtenerTokenCSRF()], 200);
    }

    else {
        responder(['error' => 'Acción no reconocida.'], 400);
    }
}

// ============================================================
// Método no permitido
// ============================================================
header('Allow: GET, POST');
responder(['error' => 'Método no permitido. Solo se permiten GET y POST.'], 405);
