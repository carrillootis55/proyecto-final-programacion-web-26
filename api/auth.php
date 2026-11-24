<?php
/*
Autenticación y control de sesión del panel administrativo.
Valida las credenciales en el servidor PHP, establece la sesión mediante cookies de sesión,
proporciona verificación del estado actual y permite cerrar la sesión.

- Autenticación administrativa desde PHP y no solo desde JavaScript.
- Cierre de sesión
- Códigos HTTP 200, 400, 401, 405, 422.
*/

require __DIR__ . '/helpers.php';

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($metodo === 'POST') {
    // Leer datos del cuerpo en formato JSON
    $cuerpo = file_get_contents('php://input');
    $entrada = json_decode($cuerpo, true);

    if (!is_array($entrada)) {
        responder(['error' => 'Solicitud incorrecta. Se esperaba un cuerpo JSON válido.'], 400);
    }

    $accion = trim($entrada['action'] ?? 'login');

    if ($accion === 'login') {
        $usuario = trim($entrada['usuario'] ?? '');
        $password = trim($entrada['password'] ?? '');

        if ($usuario === '' || $password === '') {
            responder(['error' => 'Debe ingresar el usuario y la contraseña.'], 422);
        }

        // Credenciales oficiales de administración según especificación del proyecto
        // Usuario: admin | Contraseña: admin123
        $usuarioValido = 'admin';
        $passwordValida = 'admin123';

        if ($usuario === $usuarioValido && $password === $passwordValida) {
            iniciarSesionSegura();
            session_regenerate_id(true);
            $_SESSION['admin_autenticado'] = true;
            $_SESSION['admin_usuario'] = $usuario;
            $_SESSION['admin_hora_login'] = date('Y-m-d H:i:s');

            responder([
                'exito' => true,
                'mensaje' => 'Inicio de sesión exitoso.',
                'usuario' => $usuario
            ], 200);
        } else {
            responder(['error' => 'Usuario o contraseña incorrectos.'], 401);
        }
    } elseif ($accion === 'logout') {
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
            'exito' => true,
            'mensaje' => 'Sesión cerrada correctamente.'
        ], 200);
    } else {
        responder(['error' => 'Acción no reconocida.'], 400);
    }
} elseif ($metodo === 'GET') {
    // Consultar estado de la sesión activa
    iniciarSesionSegura();

    if (esAdminAutenticado()) {
        responder([
            'autenticado' => true,
            'usuario' => $_SESSION['admin_usuario'] ?? 'admin'
        ], 200);
    } else {
        responder([
            'autenticado' => false,
            'error' => 'No hay sesión de administrador activa.'
        ], 401);
    }
} else {
    header('Allow: GET, POST');
    responder(['error' => 'Método no permitido. Solo se permite GET y POST.'], 405);
}

