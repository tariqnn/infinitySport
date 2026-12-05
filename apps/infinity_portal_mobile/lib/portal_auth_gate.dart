import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import 'home_shell.dart';
import 'notifications.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class PortalAuthGate extends StatefulWidget {
  const PortalAuthGate({super.key, required this.repository});

  final PortalRepository repository;

  @override
  State<PortalAuthGate> createState() => _PortalAuthGateState();
}

class _PortalAuthGateState extends State<PortalAuthGate> {
  final _auth = FirebaseAuth.instance;
  StreamSubscription<User?>? _authSubscription;
  User? _user;
  bool _checkingAccess = true;
  bool _hasPortalAccess = false;
  String? _role;
  bool _signingIn = false;
  bool _notificationsStarted = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _authSubscription = _auth.authStateChanges().listen(_handleAuthChange);
  }

  @override
  void dispose() {
    _authSubscription?.cancel();
    super.dispose();
  }

  Future<void> _handleAuthChange(User? user) async {
    if (!mounted) return;
    setState(() {
      _user = user;
      _checkingAccess = user != null;
      _hasPortalAccess = false;
      _role = null;
      if (user == null) _signingIn = false;
    });
    if (user == null) return;

    try {
      final snapshot = await FirebaseFirestore.instance
          .collection('users')
          .doc(user.uid)
          .get();
      final role = (snapshot.data()?['role'] ?? '').toString().toLowerCase();
      _role = role;
      final allowed = snapshot.exists &&
          const {'coach', 'admin', 'staff'}.contains(role) &&
          !user.isAnonymous;
      if (!mounted) return;
      if (!allowed) {
        setState(() {
          _checkingAccess = false;
          _message = 'This account does not have Portal staff access.';
        });
        await _auth.signOut();
        return;
      }
      // Warm the company link before portal screens start their scoped reads.
      // Keep sign-in resilient to a transient callable failure; those screens
      // surface their own company-link error and can retry on the next read.
      try {
        await widget.repository
            .resolveCompanyId()
            .timeout(const Duration(seconds: 12));
      } catch (_) {
        // The scheduled company-link sync remains a fallback.
      }
      setState(() {
        _checkingAccess = false;
        _hasPortalAccess = true;
        _message = null;
      });
      _startNotificationsInBackground();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _checkingAccess = false;
        _message =
            'Could not verify this account. Check your connection and retry.';
      });
    }
  }

  void _startNotificationsInBackground() {
    if (_notificationsStarted) return;
    _notificationsStarted = true;
    unawaited(PortalNotifications.instance.initialize().catchError((error) {
      debugPrint('Portal notifications skipped: $error');
    }));
  }

  Future<void> _signIn(String email, String password) async {
    setState(() {
      _signingIn = true;
      _message = null;
    });
    try {
      await _auth.signInWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
    } on FirebaseAuthException catch (error) {
      if (!mounted) return;
      setState(() {
        _signingIn = false;
        _message = switch (error.code) {
          'invalid-email' => 'Enter a valid email address.',
          'invalid-credential' ||
          'wrong-password' ||
          'user-not-found' =>
            'Email or password is incorrect.',
          'too-many-requests' => 'Too many attempts. Try again later.',
          'network-request-failed' =>
            'Check your internet connection and retry.',
          _ => 'Sign in failed. Please try again.',
        };
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _signingIn = false;
        _message = 'Sign in failed. Please try again.';
      });
    }
  }

  Future<void> _sendPasswordReset(String email) async {
    if (email.trim().isEmpty) {
      setState(() => _message = 'Enter your email address first.');
      return;
    }
    try {
      await _auth.sendPasswordResetEmail(email: email.trim());
      if (!mounted) return;
      setState(() => _message = 'Password reset email sent.');
    } on FirebaseAuthException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.code == 'user-not-found'
            ? 'No account was found for that email.'
            : 'Could not send the reset email. Check the address and retry.';
      });
    }
  }

  Future<void> _signOut() async {
    if (mounted) setState(() => _message = null);
    await _auth.signOut();
  }

  @override
  Widget build(BuildContext context) {
    if (_checkingAccess) {
      return const Scaffold(
        body: PortalBackground(
          child: Center(child: CircularProgressIndicator.adaptive()),
        ),
      );
    }
    if (_user != null && _hasPortalAccess) {
      return HomeShell(
        repository: widget.repository,
        staffRole: _role,
        onSignOut: _signOut,
      );
    }
    return _PortalSignInScreen(
      busy: _signingIn,
      message: _message,
      onSignIn: _signIn,
      onPasswordReset: _sendPasswordReset,
    );
  }
}

class _PortalSignInScreen extends StatefulWidget {
  const _PortalSignInScreen({
    required this.busy,
    required this.message,
    required this.onSignIn,
    required this.onPasswordReset,
  });

  final bool busy;
  final String? message;
  final void Function(String email, String password) onSignIn;
  final ValueChanged<String> onPasswordReset;

  @override
  State<_PortalSignInScreen> createState() => _PortalSignInScreenState();
}

class _PortalSignInScreenState extends State<_PortalSignInScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _hidePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: PortalBackground(
        child: LayoutBuilder(
          builder: (context, constraints) {
            // The body can receive wider constraints than the visible web
            // viewport inside Flutter's canvas. Use the viewport width so the
            // card remains fully visible on narrow phones and split-screen.
            final viewportWidth = MediaQuery.sizeOf(context).width;
            final compact = viewportWidth < 560;
            final cardWidth = (viewportWidth - (compact ? 32 : 48))
                .clamp(0.0, 500.0)
                .toDouble();
            return Center(
              child: SingleChildScrollView(
                padding: EdgeInsets.all(compact ? 16 : 24),
                child: SizedBox(
                  width: cardWidth,
                  child: GlassCard(
                    blurSigma: 22,
                    padding: EdgeInsets.all(compact ? 22 : 30),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Container(
                            width: 56,
                            height: 56,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [
                                  AppPalette.cobalt,
                                  AppPalette.electric
                                ],
                              ),
                              borderRadius: BorderRadius.circular(18),
                            ),
                            child: const Text(
                              'IS',
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          const SizedBox(height: 24),
                          Text('Infinity Portal',
                              style: Theme.of(context).textTheme.displaySmall),
                          const SizedBox(height: 8),
                          Text(
                            'Sign in with your coach or staff account to continue.',
                            style: Theme.of(context).textTheme.bodyLarge,
                          ),
                          const SizedBox(height: 26),
                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            autofillHints: const [AutofillHints.username],
                            decoration: const InputDecoration(
                              labelText: 'Email',
                              prefixIcon: Icon(Icons.alternate_email_rounded),
                            ),
                            validator: (value) =>
                                value == null || !value.contains('@')
                                    ? 'Enter your account email.'
                                    : null,
                          ),
                          const SizedBox(height: 14),
                          TextFormField(
                            controller: _passwordController,
                            obscureText: _hidePassword,
                            textInputAction: TextInputAction.done,
                            autofillHints: const [AutofillHints.password],
                            onFieldSubmitted: (_) => _submit(),
                            decoration: InputDecoration(
                              labelText: 'Password',
                              prefixIcon:
                                  const Icon(Icons.lock_outline_rounded),
                              suffixIcon: IconButton(
                                tooltip: _hidePassword
                                    ? 'Show password'
                                    : 'Hide password',
                                onPressed: () => setState(
                                    () => _hidePassword = !_hidePassword),
                                icon: Icon(_hidePassword
                                    ? Icons.visibility_outlined
                                    : Icons.visibility_off_outlined),
                              ),
                            ),
                            validator: (value) => value == null || value.isEmpty
                                ? 'Enter your password.'
                                : null,
                          ),
                          if (widget.message != null) ...[
                            const SizedBox(height: 14),
                            Text(
                              widget.message!,
                              style: TextStyle(
                                color: widget.message!.contains('sent')
                                    ? AppPalette.success
                                    : AppPalette.danger,
                              ),
                            ),
                          ],
                          const SizedBox(height: 20),
                          FilledButton.icon(
                            onPressed: widget.busy ? null : _submit,
                            icon: widget.busy
                                ? const SizedBox.square(
                                    dimension: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.login_rounded),
                            label:
                                Text(widget.busy ? 'Signing in...' : 'Sign in'),
                            style: FilledButton.styleFrom(
                              minimumSize: const Size.fromHeight(54),
                            ),
                          ),
                          Align(
                            alignment: Alignment.centerRight,
                            child: TextButton(
                              onPressed: widget.busy
                                  ? null
                                  : () => widget
                                      .onPasswordReset(_emailController.text),
                              child: const Text('Forgot password?'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    widget.onSignIn(_emailController.text, _passwordController.text);
  }
}
