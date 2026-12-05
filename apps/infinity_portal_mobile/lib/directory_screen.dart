import 'dart:async';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class DirectoryScreen extends StatefulWidget {
  const DirectoryScreen(
      {super.key,
      required this.repository,
      this.refreshVersion = 0,
      this.onBack});
  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;
  @override
  State<DirectoryScreen> createState() => _DirectoryScreenState();
}

class _DirectoryScreenState extends State<DirectoryScreen> {
  final search = TextEditingController();
  List<JsonMap> entries = [];
  bool loading = true;
  String? error;
  @override
  void initState() {
    super.initState();
    search.addListener(() => setState(() {}));
    unawaited(load());
  }

  @override
  void didUpdateWidget(covariant DirectoryScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) unawaited(load());
  }

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final rows = await widget.repository.fetchPortalDirectory();
      if (mounted) setState(() => entries = rows);
    } catch (e) {
      if (mounted) setState(() => error = '$e'.replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = search.text.trim().toLowerCase();
    final filtered = entries
        .where((row) =>
            q.isEmpty ||
            ['fullName', 'roleTitle', 'department', 'email']
                .any((key) => readString(row[key]).toLowerCase().contains(q)))
        .toList();
    return ListView(padding: const EdgeInsets.all(20), children: [
      SectionHeader(
          title: 'Team directory',
          subtitle: 'Find company colleagues and contact them.',
          icon: Icons.groups_2_rounded,
          tint: AppPalette.cobalt,
          onBack: widget.onBack),
      const SizedBox(height: 12),
      TextField(
          controller: search,
          decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: 'Search name, role, department',
              suffixIcon:
                  IconButton(onPressed: load, icon: const Icon(Icons.refresh)),
              border:
                  OutlineInputBorder(borderRadius: BorderRadius.circular(16)))),
      if (error != null)
        Padding(
            padding: const EdgeInsets.all(12),
            child: Text(error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error))),
      if (loading)
        const Center(
            child: Padding(
                padding: EdgeInsets.all(40),
                child: CircularProgressIndicator()))
      else if (filtered.isEmpty)
        const Padding(
            padding: EdgeInsets.all(30),
            child: Center(
                child: Text('No team directory entries are available yet.')))
      else
        ...filtered.map((entry) => Padding(
            padding: const EdgeInsets.only(top: 12),
            child: GlassCard(
                child: ListTile(
              leading: CircleAvatar(
                  child: Text(readString(entry['fullName'], fallback: '?')
                      .characters
                      .first
                      .toUpperCase())),
              title: Text(readString(entry['fullName'])),
              subtitle: Text(
                  '${readString(entry['roleTitle'])}${readString(entry['department']).isEmpty ? '' : ' · ${readString(entry['department'])}'}\n${readString(entry['email'])}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis),
              isThreeLine: true,
              trailing: Wrap(spacing: 0, children: [
                if (readString(entry['email']).isNotEmpty)
                  IconButton(
                      tooltip: 'Email',
                      onPressed: () => launchUrl(Uri(
                          scheme: 'mailto', path: readString(entry['email']))),
                      icon: const Icon(Icons.email_outlined)),
                if (readString(entry['phone']).isNotEmpty)
                  IconButton(
                      tooltip: 'Call',
                      onPressed: () => launchUrl(
                          Uri(scheme: 'tel', path: readString(entry['phone']))),
                      icon: const Icon(Icons.call_outlined))
              ]),
            )))),
    ]);
  }
}
