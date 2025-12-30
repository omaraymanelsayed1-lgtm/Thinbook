<?php
session_start();
require_once '../config/database.php';

header('Content-Type: application/json; charset=utf-8');


$contentType = $_SERVER['HTTP_CONTENT_TYPE'] ?? $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (is_array($data)) {
        foreach ($data as $k => $v) {
            $_REQUEST[$k] = $v;
            if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                $_POST[$k] = $v;
            }
        }
    }
}

class CartAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function getCart($userId) {
        $userId = intval($userId);
        
        $query = "SELECT c.*, b.title, b.author, b.price, b.cover_url 
                  FROM cart c 
                  JOIN books b ON c.book_id = b.id 
                  WHERE c.user_id = $userId";
        
        $result = $this->db->query($query);
        
        $items = [];
        $total = 0;
        
        while ($row = $result->fetch_assoc()) {
            $subtotal = $row['price'] * $row['quantity'];
            $total += $subtotal;
            $items[] = $row;
        }
        
        return ['success' => true, 'items' => $items, 'total' => $total];
    }
    
    public function addToCart($userId, $bookId, $quantity = 1) {
        $userId = intval($userId);
        $bookId = intval($bookId);
        $quantity = intval($quantity);
        

        $bookQuery = "SELECT id, price FROM books WHERE id = $bookId AND status = 'available'";
        $bookResult = $this->db->query($bookQuery);
        
        if ($bookResult->num_rows === 0) {
            return ['success' => false, 'message' => 'Book not available'];
        }
        

        $checkQuery = "SELECT id, quantity FROM cart WHERE user_id = $userId AND book_id = $bookId";
        $checkResult = $this->db->query($checkQuery);
        
        if ($checkResult->num_rows > 0) {

            $cartItem = $checkResult->fetch_assoc();
            $newQuantity = $cartItem['quantity'] + $quantity;
            $updateQuery = "UPDATE cart SET quantity = $newQuantity WHERE id = {$cartItem['id']}";
            
            if ($this->db->query($updateQuery)) {
                return ['success' => true, 'action' => 'updated'];
            }
        } else {

            $insertQuery = "INSERT INTO cart (user_id, book_id, quantity) VALUES ($userId, $bookId, $quantity)";
            
            if ($this->db->query($insertQuery)) {
                return ['success' => true, 'action' => 'added'];
            }
        }
        
        return ['success' => false, 'message' => 'Failed to add to cart'];
    }
    
    public function updateCartItem($userId, $bookId, $quantity) {
        $userId = intval($userId);
        $bookId = intval($bookId);
        $quantity = intval($quantity);
        
        if ($quantity <= 0) {
            return $this->removeFromCart($userId, $bookId);
        }
        
        $query = "UPDATE cart SET quantity = $quantity WHERE user_id = $userId AND book_id = $bookId";
        
        if ($this->db->query($query)) {
            return ['success' => true];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
    
    public function removeFromCart($userId, $bookId) {
        $userId = intval($userId);
        $bookId = intval($bookId);
        
        $query = "DELETE FROM cart WHERE user_id = $userId AND book_id = $bookId";
        
        if ($this->db->query($query)) {
            return ['success' => true];
        }
        
        return ['success' => false, 'message' => 'Remove failed'];
    }
    
    public function clearCart($userId) {
        $userId = intval($userId);
        
        $query = "DELETE FROM cart WHERE user_id = $userId";
        
        if ($this->db->query($query)) {
            return ['success' => true];
        }
        
        return ['success' => false, 'message' => 'Clear failed'];
    }
    
    public function getCartCount($userId) {
        $userId = intval($userId);
        
        $query = "SELECT SUM(quantity) as count FROM cart WHERE user_id = $userId";
        $result = $this->db->query($query);
        
        if ($result->num_rows > 0) {
            $row = $result->fetch_assoc();
            return ['success' => true, 'count' => $row['count'] ?: 0];
        }
        
        return ['success' => true, 'count' => 0];
    }
}

$api = new CartAPI();

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$userId = $_SESSION['user_id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? '';
    
    switch($action) {
        case 'get':
            echo json_encode($api->getCart($userId));
            break;
            
        case 'count':
            echo json_encode($api->getCartCount($userId));
            break;
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'add':
            $bookId = $_POST['book_id'] ?? 0;
            $quantity = $_POST['quantity'] ?? 1;
            echo json_encode($api->addToCart($userId, $bookId, $quantity));
            break;
            
        case 'update':
            $bookId = $_POST['book_id'] ?? 0;
            $quantity = $_POST['quantity'] ?? 1;
            echo json_encode($api->updateCartItem($userId, $bookId, $quantity));
            break;
            
        case 'remove':
            $bookId = $_POST['book_id'] ?? 0;
            echo json_encode($api->removeFromCart($userId, $bookId));
            break;
            
        case 'clear':
            echo json_encode($api->clearCart($userId));
            break;
    }
}
?>