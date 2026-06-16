import 'package:flutter/material.dart';
import '../models/product_model.dart';
import '../widgets/food_card.dart';

class HomeScreen extends StatelessWidget {
  HomeScreen({super.key});

  // Dummy data for testing UI before Firebase is integrated
  final List<Product> dummyProducts = [
    Product(
      productId: '1',
      name: 'Maggi',
      price: 50,
      imageUrl: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841',
      category: 'Snacks',
      available: true,
    ),
    Product(
      productId: '2',
      name: 'Cold Coffee',
      price: 60,
      imageUrl: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735',
      category: 'Beverages',
      available: true,
    ),
    Product(
      productId: '3',
      name: 'Grilled Sandwich',
      price: 80,
      imageUrl: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af',
      category: 'Snacks',
      available: false,
    ),
    Product(
      productId: '4',
      name: 'Veg Burger',
      price: 70,
      imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd',
      category: 'Meals',
      available: true,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ChitCanteen Menu'),
        backgroundColor: Colors.blueAccent,
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            icon: const Icon(Icons.shopping_cart),
            onPressed: () {
              // TODO: Navigate to Cart Screen
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Cart functionality coming soon!')),
              );
            },
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(8.0),
        child: GridView.builder(
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            childAspectRatio: 0.75,
            crossAxisSpacing: 10,
            mainAxisSpacing: 10,
          ),
          itemCount: dummyProducts.length,
          itemBuilder: (context, index) {
            final product = dummyProducts[index];
            return FoodCard(
              product: product,
              onAdd: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('${product.name} added to cart!')),
                );
              },
            );
          },
        ),
      ),
    );
  }
}
