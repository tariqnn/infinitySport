import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';

import 'home_shell.dart';
import 'launch_experience_screen.dart';
import 'firebase_portal_repository.dart';
import 'portal_auth_gate.dart';
import 'portal_repository.dart';
import 'theme.dart';

class InfinityPortalApp extends StatelessWidget {
  const InfinityPortalApp({
    super.key,
    this.repository,
    this.bootstrap,
  }) : assert(repository != null || bootstrap != null);

  final PortalRepository? repository;
  final Future<PortalRepository>? bootstrap;

  @override
  Widget build(BuildContext context) {
    return LiquidGlassWidgets.wrap(
      brightnessResolver: Theme.maybeBrightnessOf,
      theme: GlassThemeData.simple(
        blur: 10,
        thickness: 30,
        quality: GlassQuality.standard,
        brightness: Brightness.dark,
      ),
      child: MaterialApp(
        title: 'Infinity Portal',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light(),
        home: repository != null
            ? HomeShell(repository: repository!)
            : _BootstrapGate(bootstrap: bootstrap!),
      ),
    );
  }
}

class _BootstrapGate extends StatelessWidget {
  const _BootstrapGate({
    required this.bootstrap,
  });

  final Future<PortalRepository> bootstrap;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<PortalRepository>(
      future: bootstrap,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Scaffold(
            body: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  'Portal setup failed.\n${snapshot.error}',
                  textAlign: TextAlign.center,
                ),
              ),
            ),
          );
        }

        final repository = snapshot.data;
        if (repository == null) {
          return const LaunchExperienceScreen();
        }
        if (repository is FirebasePortalRepository) {
          if (const bool.fromEnvironment('PORTAL_LOCAL_SINGLE_USER_NO_AUTH')) {
            return HomeShell(repository: repository, staffRole: 'admin');
          }
          return PortalAuthGate(repository: repository);
        }
        return HomeShell(
          repository: repository,
          staffRole: repository is HttpPortalRepository &&
                  repository.isLocalSingleUserPreview
              ? 'admin'
              : null,
        );
      },
    );
  }
}
