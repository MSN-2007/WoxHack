<?php
function e($v) { return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8'); }
function require_login() { if (empty($_SESSION['user_id'])) { header('Location: login.php'); exit; } }
function current_user($conn) {
    $s=$conn->prepare("SELECT id,name,email,role,organization FROM users WHERE id=?");
    $s->bind_param("i", $_SESSION['user_id']); $s->execute();
    return $s->get_result()->fetch_assoc();
}
function log_event($conn,$request_id,$actor_id,$event,$details) {
    $prev='GENESIS';
    $r=$conn->query("SELECT entry_hash FROM consent_logs ORDER BY id DESC LIMIT 1");
    if($r && $r->num_rows) $prev=$r->fetch_assoc()['entry_hash'];
    $created=date('Y-m-d H:i:s');
    $hash=hash('sha256',$prev.'|'.$request_id.'|'.$actor_id.'|'.$event.'|'.$details.'|'.$created);
    $s=$conn->prepare("INSERT INTO consent_logs(request_id,actor_id,event,details,previous_hash,entry_hash,created_at) VALUES(?,?,?,?,?,?,?)");
    $s->bind_param("iisssss",$request_id,$actor_id,$event,$details,$prev,$hash,$created); $s->execute();
}
