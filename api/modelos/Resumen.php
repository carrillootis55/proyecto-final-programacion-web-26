<?php
// Modelo: obtiene los contadores calculados por MySQL.
function consultarResumen(PDO $pdo): array {
    return $pdo->query('SELECT * FROM vista_resumen_admin')->fetch();
}
