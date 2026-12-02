<?php
// Modelo: cuenta los registros directamente desde las tablas (no depende de ninguna vista de MySQL).
function consultarResumen(PDO $pdo): array {
    $tablas = [
        'contactos'   => 'contactos',
        'paquetes'    => 'paquetes',
        'fotografias' => 'fotografias',
        'fotografos'  => 'fotografos',
        'modelos'     => 'modelos',
        'usuarios'    => 'usuarios',
    ];
    $resumen = [];
    foreach ($tablas as $clave => $tabla) {
        try {
            $resumen[$clave] = (int) $pdo->query("SELECT COUNT(*) FROM `$tabla`")->fetchColumn();
        } catch (PDOException $e) {
            error_log('[Resumen.php] ' . $tabla . ': ' . $e->getMessage());
            $resumen[$clave] = 0;
        }
    }
    return $resumen;
}