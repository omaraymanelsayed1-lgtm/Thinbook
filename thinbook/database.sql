
CREATE DATABASE IF NOT EXISTS thinbook;
USE thinbook;


CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('reader', 'volunteer', 'admin', 'donor') DEFAULT 'reader',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);


CREATE TABLE IF NOT EXISTS books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    author VARCHAR(150) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    book_condition ENUM('New', 'Like New', 'Good', 'Fair', 'Poor') DEFAULT 'Good',
    cover_url VARCHAR(500),
    description TEXT,
    video_id VARCHAR(100),
    status ENUM('available', 'sold', 'reserved') DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);


CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    user_name VARCHAR(100) NOT NULL,
    user_email VARCHAR(100) NOT NULL,
    shipping_address TEXT NOT NULL,
    total_amount DECIMAL(10,2) NOT NULL,
    status ENUM('pending', 'assigned', 'picked_up', 'delivered', 'cancelled') DEFAULT 'pending',
    payment_method VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    book_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    price DECIMAL(10,2) NOT NULL,
    title VARCHAR(200) NOT NULL,
    author VARCHAR(150) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS cart (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    book_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    UNIQUE KEY unique_cart_item (user_id, book_id)
);


CREATE TABLE IF NOT EXISTS wishlist (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    book_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    UNIQUE KEY unique_wishlist (user_id, book_id)
);


CREATE TABLE IF NOT EXISTS donations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    user_name VARCHAR(100),
    donation_type ENUM('financial', 'book') NOT NULL,
    amount DECIMAL(10,2),
    book_title VARCHAR(200),
    book_author VARCHAR(150),
    book_condition VARCHAR(50),
    pickup_address TEXT,
    notes TEXT,
    payment_method VARCHAR(50),
    status ENUM('pending', 'approved', 'rejected', 'picked_up') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);


CREATE TABLE IF NOT EXISTS assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    volunteer_id INT NOT NULL,
    volunteer_name VARCHAR(100) NOT NULL,
    status ENUM('assigned', 'picked_up', 'delivered', 'cancelled') DEFAULT 'assigned',
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    delivered_at TIMESTAMP NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (volunteer_id) REFERENCES users(id) ON DELETE CASCADE
);


INSERT INTO users (name, email, password, role) VALUES
('Omar', 'reader@thinbook.org', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'reader'),
('Abdo', 'volunteer@thinbook.org', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'volunteer'),
('Ali', 'admin@thinbook.org', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin'),
('Hamdy', 'h@example.com', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'reader'),
('Fawzy', 'f@example.com', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'donor');

INSERT INTO books (title, author, price, book_condition, cover_url, description, video_id, status) VALUES
('How We Think', 'John Dewey', 24.99, 'Good', 'https://m.media-amazon.com/images/I/819wDKmo6yL._SY466_.jpg', 'A classic work on the nature of human thought and education.', 'dQw4w9WgXcQ', 'available'),
('Inside The Third Reich', 'Albert Speer', 18.50, 'Fair', 'https://m.media-amazon.com/images/I/51RnNp4PnzL._SY445_SX342_ML2_.jpg', 'A detailed memoir of the Nazi era by Hitler''s architect.', 'dQw4w9WgXcQ', 'available'),
('Oliver Twist', 'Charles Dickens', 32.00, 'New', 'https://m.media-amazon.com/images/I/71SU2rtqbnL._SY466_.jpg', 'The story of an orphan boy''s struggle in London.', 'dQw4w9WgXcQ', 'available'),
('Man''s Search For Meaning', 'Viktor Frankl', 21.95, 'Good', 'https://m.media-amazon.com/images/I/81UhnGT7BvL._SY466_.jpg', 'A psychologist''s memoir of life in Nazi death camps.', 'dQw4w9WgXcQ', 'available'),
('Founding Fathers', 'Joseph J. Ellis', 27.50, 'Like New', 'https://m.media-amazon.com/images/I/41-6YlqjY-L._SY445_SX342_FMwebp_.jpg', 'A study of the key figures who built the United States.', 'dQw4w9WgXcQ', 'available'),
('The Great Gatsby', 'F. Scott Fitzgerald', 19.99, 'Good', 'https://m.media-amazon.com/images/I/71FTb9X6wsL._AC_UF1000,1000_QL80_.jpg', 'A classic novel of the Jazz Age.', 'dQw4w9WgXcQ', 'available');