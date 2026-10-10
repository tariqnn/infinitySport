import 'dart:developer' as developer;

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

Future<FirebaseApp> ensureFirebaseInitialized() async {
  final app = Firebase.apps.isNotEmpty
      ? Firebase.app()
      : await Firebase.initializeApp(options: infinityFirebaseOptions);
  await _ensureAnonymousAuth();
  return app;
}

Future<void> _ensureAnonymousAuth() async {
  final auth = FirebaseAuth.instance;
  if (auth.currentUser != null) return;

  try {
    await auth.signInAnonymously();
  } on FirebaseAuthException catch (error) {
    developer.log(
      'Anonymous auth failed (${error.code}). Enable Anonymous sign-in in Firebase Console.',
      name: 'firebase_bootstrap',
    );
    rethrow;
  }
}

const FirebaseOptions _androidFirebaseOptions = FirebaseOptions(
  apiKey: 'AIzaSyBHrQ5zb8lCJTVXWVFUjwGJgdUoR4LqvVY',
  appId: '1:43103034790:android:f6bda6e4f1c244ef71c367',
  messagingSenderId: '43103034790',
  projectId: 'infintysports-62c45',
  storageBucket: 'infintysports-62c45.firebasestorage.app',
);

const FirebaseOptions _iosFirebaseOptions = FirebaseOptions(
  apiKey: 'AIzaSyAIBMjVZrCaORLuYLAa1IZo2PgO3qghW1s',
  appId: '1:43103034790:ios:64c371c79906dc2971c367',
  messagingSenderId: '43103034790',
  projectId: 'infintysports-62c45',
  storageBucket: 'infintysports-62c45.firebasestorage.app',
  iosBundleId: 'com.infinitysports.app',
);

FirebaseOptions get infinityFirebaseOptions {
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
