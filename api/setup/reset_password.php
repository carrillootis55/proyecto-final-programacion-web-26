<?php
// Script de inicialización segura para resetear
// contraseñas de usuarios existentes o crear el primer administrador.
//
// INSTRUCCIONES DE USO:
//   1. Accede a este archivo SOLO desde la línea de comandos de PHP:
//      C:\xampp\php\php.exe api\setup\reset_password.php
//   2. NUNCA exponer este archivo en producción.
//   3. Eliminar o mover fuera de htdocs una vez configurado.
//   4. Para cambiar la contraseña de un usuario, editar la variable $configuracion.
//
// SEGURIDAD: Este script solo corre desde CLI. Si se llama desde web, se detiene.

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    echo "Este script solo puede ejecutarse desde la línea de comandos.\n";
    exit(1);
}

require __DIR__ . '/../db.php';

// ============================================================
// CONFIGURACIÓN — Editar aquí
// ============================================================

$configuracion = [
    // Usuario a modificar (nombre_usuario)
    'nombre_usuario'    => 'admin_hormiga',

    // Nueva contraseña (mínimo 8 caracteres)
    'nueva_contrasena'  => '',

    // Si es true, crea el usuario si no existe (solo para primer admin)
    'crear_si_no_existe' => false,

    // Datos para crear usuario nuevo (solo si crear_si_no_existe = true)
    'nuevo_usuario' => [
        'nombre_usuario' => 'admin_hormiga',
        'correo'         => 'admin@hormigavisual.local',
        'id_rol'         => 1,   // 1=admin, 2=gestor_catalogo, 3=gestor_contenido
    ]
];

// ============================================================
// EJECUCIÓN
// ============================================================

echo "=== RESET DE CONTRASEÑA — Hormiga Visual ===\n";
echo "Fecha: " . date('Y-m-d H:i:s') . "\n\n";

// Solicitar y validar la nueva contraseña.
echo "Ingresa la nueva contraseña: ";
$configuracion['nueva_contrasena'] = rtrim(fgets(STDIN), "\r\n");

if (strlen($configuracion['nueva_contrasena']) < 8 ||
    strlen($configuracion['nueva_contrasena']) > 72 ||
    str_contains($configuracion['nueva_contrasena'], "\0")) {

    echo "ERROR: La contraseña debe tener entre 8 y 72 bytes y no contener caracteres nulos.\n";
    exit(1);
}

$pdo = conectar();

// Buscar usuario
$stmt = $pdo->prepare('SELECT id_usuario, nombre_usuario, estado, id_rol FROM usuarios WHERE nombre_usuario = :u LIMIT 1');
$stmt->execute(['u' => $configuracion['nombre_usuario']]);
$usuario = $stmt->fetch();

if (!$usuario) {
    if (!$configuracion['crear_si_no_existe']) {
        echo "ERROR: El usuario '{$configuracion['nombre_usuario']}' no existe en la base de datos.\n";
        echo "Para crearlo, establece 'crear_si_no_existe' => true en la configuración.\n";
        exit(1);
    }

    // Crear usuario nuevo
    $nuevoHash = password_hash($configuracion['nueva_contrasena'], PASSWORD_BCRYPT, ['cost' => 12]);
    $n = $configuracion['nuevo_usuario'];

    $stmt = $pdo->prepare(
        'INSERT INTO usuarios (nombre_usuario, correo, password_hash, id_rol, estado)
         VALUES (:nombre_usuario, :correo, :password_hash, :id_rol, "ACTIVO")'
    );
    $stmt->execute([
        'nombre_usuario' => $n['nombre_usuario'],
        'correo'         => $n['correo'],
        'password_hash'  => $nuevoHash,
        'id_rol'         => $n['id_rol']
    ]);

    echo "✅ Usuario '{$n['nombre_usuario']}' creado correctamente.\n";
    echo "   Correo: {$n['correo']}\n";
    echo "   Contraseña: [la que especificaste en la configuración]\n";
    echo "   Rol ID: {$n['id_rol']}\n";
    exit(0);
}

// Actualizar contraseña del usuario existente
$nuevoHash = password_hash($configuracion['nueva_contrasena'], PASSWORD_BCRYPT, ['cost' => 12]);

$stmt = $pdo->prepare(
    'UPDATE usuarios SET password_hash = :hash WHERE nombre_usuario = :u'
);
$stmt->execute([
    'hash' => $nuevoHash,
    'u'    => $configuracion['nombre_usuario']
]);

echo "✅ Contraseña actualizada correctamente.\n";
echo "   Usuario: {$usuario['nombre_usuario']}\n";
echo "   ID: {$usuario['id_usuario']}\n";
echo "   Estado: {$usuario['estado']}\n";
echo "   Nueva contraseña: [la que especificaste en la configuración]\n";
echo "\n⚠️  Recuerda borrar o mover este script fuera de htdocs.\n";

