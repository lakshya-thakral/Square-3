import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'screens/login_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Firebase initialization
  // Note: You must configure google-services.json for Android and GoogleService-Info.plist for iOS manually.
  await Firebase.initializeApp();
  runApp(const SquareOneApp());
}

class SquareOneApp extends StatelessWidget {
  const SquareOneApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SquareOne - ChitCanteen',
      theme: ThemeData(
        primarySwatch: Colors.blue,
        visualDensity: VisualDensity.adaptivePlatformDensity,
        useMaterial3: true,
      ),
      home: const LoginScreen(),
    );
  }
}
