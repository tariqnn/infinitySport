import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

Future<FirebaseApp> ensureFirebaseInitialized() async {
  final app = Firebase.apps.isNotEmpty
      ? Firebase.app()
      : await Firebase.initializeApp(options: infinityFirebaseOptions);
  if (kDebugMode &&
      const bool.fromEnvironment('PORTAL_USE_FIREBASE_EMULATORS')) {
    final host = kIsWeb
        ? '127.0.0.1'
        : defaultTargetPlatform == TargetPlatform.android
            ? '10.0.2.2'
            : '127.0.0.1';
    await FirebaseAuth.instance.useAuthEmulator(host, 9099);
    FirebaseFirestore.instance.useFirestoreEmulator(host, 8080);
    FirebaseFirestore.instance.settings =
        const Settings(persistenceEnabled: false);
  }
  return app;
}

const FirebaseOptions _androidFirebaseOptions = FirebaseOptions(
  apiKey: 'AIzaSyBHrQ5zb8lCJTVXWVFUjwGJgdUoR4LqvVY',
  appId: '1:43103034790:android:d0b2aa9fbe2ea7c171c367',
  messagingSenderId: '43103034790',
  projectId: 'infintysports-62c45',
  storageBucket: 'infintysports-62c45.firebasestorage.app',
);

const FirebaseOptions _webFirebaseOptions = FirebaseOptions(
  apiKey: 'AIzaSyD9zXb_5drVmFPNPxqD14awK02DgspcWH8',
  appId: '1:43103034790:web:3300d969086efffd71c367',
  authDomain: 'infintysports-62c45.firebaseapp.com',
  messagingSenderId: '43103034790',
  projectId: 'infintysports-62c45',
  storageBucket: 'infintysports-62c45.firebasestorage.app',
  measurementId: 'G-WNJR8MTBZC',
);

const FirebaseOptions _iosFirebaseOptions = FirebaseOptions(
  apiKey: 'AIzaSyAIBMjVZrCaORLuYLAa1IZo2PgO3qghW1s',
  appId: '1:43103034790:ios:1ed92be212575a7271c367',
  messagingSenderId: '43103034790',
  projectId: 'infintysports-62c45',
  storageBucket: 'infintysports-62c45.firebasestorage.app',
  iosBundleId: 'com.infinitysports.portal',
);

FirebaseOptions get infinityFirebaseOptions {
  if (kIsWeb) return _webFirebaseOptions;

  switch (defaultTargetPlatform) {
    case TargetPlatform.iOS:
    case TargetPlatform.macOS:
      return _iosFirebaseOptions;
    case TargetPlatform.android:
    case TargetPlatform.fuchsia:
    case TargetPlatform.linux:
    case TargetPlatform.windows:
      return _androidFirebaseOptions;
  }
}
