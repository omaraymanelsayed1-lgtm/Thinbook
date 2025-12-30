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

class WishlistAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function getWishlist($userId) {
        $userId = intval($userId);
        
        $query = "SELECT w.*, b.title, b.author, b.price, b.cover_url, b.book_condition 
                  FROM wishlist w 
                  JOIN books b ON w.book_id = b.id 
                  WHERE w.user_id = $userId 
                  ORDER BY w.created_at DESC";
        
        $result = $this->db->query($query);
        
        $wishlist = [];
        while ($row = $result->fetch_assoc()) {
            $wishlist[] = $row;
        }
        
        return ['success' => true, 'wishlist' => $wishlist];
    }
    
    public function addToWishlist($userId, $bookId) {
        $userId = intval($userId);
        $bookId = intval($bookId);
        

        $bookQuery = "SELECT id FROM books WHERE id = $bookId";
        $bookResult = $this->db->query($bookQuery);
        
        if ($bookResult->num_rows === 0) {
            return ['success' => false, 'message' => 'Book not found'];
        }
        

        $checkQuery = "SELECT id FROM wishlist WHERE user_id = $userId AND book_id = $bookId";
        if ($this->db->query($checkQuery)->num_rows > 0) {
            return ['success' => false, 'message' => 'Already in wishlist'];
        }
        
        $query = "INSERT INTO wishlist (user_id, book_id) VALUES ($userId, $bookId)";
        
        if ($this->db->query($query)) {
            return ['success' => true, 'message' => 'Added to wishlist'];
        }
        
        return ['success' => false, 'message' => 'Failed to add to wishlist'];
    }
    
    public function removeFromWishlist($userId, $bookId) {
        $userId = intval($userId);
        $bookId = intval($bookId);
        
        $query = "DELETE FROM wishlist WHERE user_id = $userId AND book_id = $bookId";
        
        if ($this->db->query($query)) {
            return ['success' => true, 'message' => 'Removed from wishlist'];
        }
        
        return ['success' => false, 'message' => 'Failed to remove'];
    }
    
    public function isInWishlist($userId, $bookId) {
        $userId = intval($userId);
        $bookId = intval($bookId);
        
        $query = "SELECT id FROM wishlist WHERE user_id = $userId AND book_id = $bookId";
        $result = $this->db->query($query);
        
        return ['success' => true, 'in_wishlist' => ($result->num_rows > 0)];
    }
}

$api = new WishlistAPI();

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$userId = $_SESSION['user_id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? '';
    
    switch($action) {
        case 'get':
            echo json_encode($api->getWishlist($userId));
            break;
            
        case 'check':
            $bookId = $_GET['book_id'] ?? 0;
            echo json_encode($api->isInWishlist($userId, $bookId));
            break;
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'add':
            $bookId = $_POST['book_id'] ?? 0;
            echo json_encode($api->addToWishlist($userId, $bookId));
            break;
            
        case 'remove':
            $bookId = $_POST['book_id'] ?? 0;
            echo json_encode($api->removeFromWishlist($userId, $bookId));
            break;
            
        case 'toggle':
            $bookId = $_POST['book_id'] ?? 0;
            

            $check = $api->isInWishlist($userId, $bookId);
            
            if ($check['in_wishlist']) {
                echo json_encode($api->removeFromWishlist($userId, $bookId));
            } else {
                echo json_encode($api->addToWishlist($userId, $bookId));
            }
            break;
    }
}
?>