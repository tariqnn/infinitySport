import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';

import 'app.dart';
import 'firebase_bootstrap.dart';
import 'firebase_portal_repository.dart';
import 'portal_repository.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await LiquidGlassWidgets.initialize(enablePerformanceMonitor: kDebugMode);

  runApp(
    InfinityPortalApp(
      bootstrap: _bootstrapRepository(),
    ),
  );
}

Future<PortalRepository> _bootstrapRepository() async {
  const portalApiBaseUrl = String.fromEnvironment('PORTAL_API_BASE_URL');
  if (portalApiBaseUrl.isNotEmpty) {
    if (kReleaseMode) {
      throw StateError(
        'Direct Portal API mode is only available in debug builds. '
        'Release builds must use the authenticated Firebase Portal flow.',
      );
    }
    return HttpPortalRepository(baseUrl: portalApiBaseUrl);
  }

  final startedAt = DateTime.now();

  try {
    await ensureFirebaseInitialized();
    if (const bool.fromEnvironment('PORTAL_LOCAL_SINGLE_USER_NO_AUTH')) {
      // Silent Firebase identity keeps the app login-free while allowing the
      // existing Portal Firestore rules and callable functions to identify it.
      if (FirebaseAuth.instance.currentUser == null) {
        await FirebaseAuth.instance.signInAnonymously();
      }
    }
  } catch (error) {
    debugPrint('Firebase bootstrap failed: $error');
    rethrow;
  }

  const minimumSplash = Duration(milliseconds: 900);
  final elapsed = DateTime.now().difference(startedAt);
  if (elapsed < minimumSplash) {
    await Future<void>.delayed(minimumSplash - elapsed);
  }

  return FirebasePortalRepository();
}
