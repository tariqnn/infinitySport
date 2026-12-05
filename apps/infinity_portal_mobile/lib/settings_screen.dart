import 'dart:async';

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _timezone = TextEditingController();
  final _bookingWindow = TextEditingController();
  final _notifyEmail = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant SettingsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) unawaited(_load());
  }

  @override
  void dispose() {
    _timezone.dispose();
    _bookingWindow.dispose();
    _notifyEmail.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final settings = await widget.repository.fetchCompanySettings();
      if (!mounted) return;
      _timezone.text = readString(settings['timezone'], fallback: 'Asia/Amman');
      _bookingWindow.text =
          readString(settings['bookingWindowDays'], fallback: '30');
      _notifyEmail.text = readString(settings['notifyEmail']);
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    final windowDays = int.tryParse(_bookingWindow.text.trim());
    final timezone = _timezone.text.trim();
    final email = _notifyEmail.text.trim();
    if (timezone.isEmpty ||
        windowDays == null ||
        windowDays < 1 ||
        windowDays > 365) {
      setState(() =>
          _error = 'Enter a timezone and a booking window from 1 to 365 days.');
      return;
    }
    if (email.isNotEmpty &&
        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      setState(() => _error = 'Enter a valid notification email address.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.saveCompanySettings({
        'timezone': timezone,
        'bookingWindowDays': windowDays,
        'notifyEmail': email,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Settings saved for the portal team.')),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
        children: [
          SectionHeader(
            title: 'Settings',
            subtitle: 'Company preferences shared with the portal website.',
            icon: Icons.tune_rounded,
            tint: AppPalette.electric,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 12),
          if (_error != null) ...[
            GlassCard(
              tint: const Color(0xFF321B28),
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  const Icon(Icons.error_outline_rounded,
                      color: AppPalette.danger),
                  const SizedBox(width: 10),
                  Expanded(child: Text(_error!)),
                  IconButton(
                    tooltip: 'Retry loading settings',
                    onPressed: _loading ? null : _load,
                    icon: const Icon(Icons.refresh_rounded),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
          if (_loading)
            const LoadingBlock(label: 'Loading company settings…')
          else ...[
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Organization',
                      style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 6),
                  Text(
                    'The timezone controls how portal dates and scheduled activity are displayed.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 18),
                  TextField(
                    controller: _timezone,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(
                      labelText: 'Timezone',
                      hintText: 'Asia/Amman',
                      prefixIcon: Icon(Icons.public_rounded),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Booking rules',
                      style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 6),
                  Text(
                    'Set how far ahead members can reserve facilities.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 18),
                  TextField(
                    controller: _bookingWindow,
                    keyboardType: TextInputType.number,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(
                      labelText: 'Booking window (days)',
                      prefixIcon: Icon(Icons.calendar_month_rounded),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Notifications',
                      style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 6),
                  Text(
                    'Email address for company activity and system alerts.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 18),
                  TextField(
                    controller: _notifyEmail,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.done,
                    decoration: const InputDecoration(
                      labelText: 'Notification email',
                      prefixIcon: Icon(Icons.alternate_email_rounded),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 52,
              child: FilledButton.icon(
                onPressed: _saving ? null : _save,
                icon: _saving
                    ? const SizedBox.square(
                        dimension: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.save_rounded),
                label: Text(_saving ? 'Saving…' : 'Save settings'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
