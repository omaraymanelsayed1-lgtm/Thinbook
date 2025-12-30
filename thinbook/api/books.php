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

class BooksAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function getAllBooks() {
        $query = "SELECT * FROM books WHERE status = 'available' ORDER BY created_at DESC";
        $result = $this->db->query($query);
        
        $books = [];
        while ($row = $result->fetch_assoc()) {
            $books[] = $row;
        }
        
        return ['success' => true, 'books' => $books];
    }
    
    public function getBook($id) {
        $id = intval($id);
        $query = "SELECT * FROM books WHERE id = $id";
        $result = $this->db->query($query);
        
        if ($result->num_rows === 1) {
            return ['success' => true, 'book' => $result->fetch_assoc()];
        }
        
        return ['success' => false, 'message' => 'Book not found'];
    }
    
    public function addBook($title, $author, $price, $condition, $description, $cover_url = '', $video_id = '') {
        if (!isset($_SESSION['user_id']) || $_SESSION['user_role'] !== 'admin') {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $title = $this->db->real_escape_string($title);
        $author = $this->db->real_escape_string($author);
        $price = floatval($price);
        $condition = $this->db->real_escape_string($condition);
        $description = $this->db->real_escape_string($description);
        $cover_url = $this->db->real_escape_string($cover_url);
        $video_id = $this->db->real_escape_string($video_id);
        
        $query = "INSERT INTO books (title, author, price, book_condition, description, cover_url, video_id) 
                  VALUES ('$title', '$author', $price, '$condition', '$description', '$cover_url', '$video_id')";
        
        if ($this->db->query($query)) {
            return ['success' => true, 'book_id' => $this->db->insert_id];
        }
        
        return ['success' => false, 'message' => 'Failed to add book'];
    }
    
    public function updateBookStatus($bookId, $status) {
        $bookId = intval($bookId);
        $status = $this->db->real_escape_string($status);
        
        $query = "UPDATE books SET status = '$status' WHERE id = $bookId";
        
        if ($this->db->query($query)) {
            return ['success' => true];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
    
    public function searchBooks($keyword) {
        $keyword = $this->db->real_escape_string($keyword);
        
        $query = "SELECT * FROM books WHERE 
                  (title LIKE '%$keyword%' OR 
                  author LIKE '%$keyword%' OR 
                  description LIKE '%$keyword%') AND 
                  status = 'available'";
        
        $result = $this->db->query($query);
        
        $books = [];
        while ($row = $result->fetch_assoc()) {
            $books[] = $row;
        }
        
        return ['success' => true, 'books' => $books];
    }
}

$api = new BooksAPI();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['action'])) {
        switch($_GET['action']) {
            case 'get_all':
                echo json_encode($api->getAllBooks());
                break;
                
            case 'get_book':
                $id = $_GET['id'] ?? 0;
                echo json_encode($api->getBook($id));
                break;
                
            case 'search':
                $keyword = $_GET['keyword'] ?? '';
                echo json_encode($api->searchBooks($keyword));
                break;
        }
    } else {
        echo json_encode($api->getAllBooks());
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'add_book':
            $title = $_POST['title'] ?? '';
            $author = $_POST['author'] ?? '';
            $price = $_POST['price'] ?? 0;
            $condition = $_POST['condition'] ?? 'Good';
            $description = $_POST['description'] ?? '';
            $cover_url = $_POST['cover_url'] ?? '';
            $video_id = $_POST['video_id'] ?? '';
            echo json_encode($api->addBook($title, $author, $price, $condition, $description, $cover_url, $video_id));
            break;
            
        case 'update_status':
            $bookId = $_POST['book_id'] ?? 0;
            $status = $_POST['status'] ?? 'available';
            echo json_encode($api->updateBookStatus($bookId, $status));
            break;
    }
}
?>