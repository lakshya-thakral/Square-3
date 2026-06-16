class Product {
  final String productId;
  final String name;
  final double price;
  final String imageUrl;
  final String category;
  final bool available;

  Product({
    required this.productId,
    required this.name,
    required this.price,
    required this.imageUrl,
    required this.category,
    required this.available,
  });

  factory Product.fromMap(Map<String, dynamic> data, String documentId) {
    return Product(
      productId: documentId,
      name: data['name'] ?? '',
      price: (data['price'] ?? 0.0).toDouble(),
      imageUrl: data['imageUrl'] ?? '',
      category: data['category'] ?? '',
      available: data['available'] ?? false,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'name': name,
      'price': price,
      'imageUrl': imageUrl,
      'category': category,
      'available': available,
    };
  }
}
