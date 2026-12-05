import 'dart:async';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class DocumentsScreen extends StatefulWidget {
  const DocumentsScreen(
      {super.key,
      required this.repository,
      required this.staffRole,
      this.refreshVersion = 0,
      this.onBack});
  final PortalRepository repository;
  final String staffRole;
  final int refreshVersion;
  final VoidCallback? onBack;
  @override
  State<DocumentsScreen> createState() => _DocumentsScreenState();
}

class _DocumentsScreenState extends State<DocumentsScreen> {
  final search = TextEditingController();
  List<JsonMap> documents = [];
  bool loading = true;
  String? error;
  @override
  void initState() {
    super.initState();
    search.addListener(() => setState(() {}));
    unawaited(load());
  }

  @override
  void didUpdateWidget(covariant DocumentsScreen oldWidget) {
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
      final rows = await widget.repository.fetchPortalDocuments();
      if (mounted) {
        setState(() => documents = rows.where((row) {
              final access = row['access'];
              return access is! List ||
                  access.isEmpty ||
                  access.contains(widget.staffRole) ||
                  access.contains('admin');
            }).toList());
      }
    } catch (e) {
      if (mounted) setState(() => error = '$e'.replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = search.text.trim().toLowerCase();
    final filtered = documents
        .where((row) =>
            q.isEmpty ||
            ['name', 'folder', 'uploadedBy']
                .any((key) => readString(row[key]).toLowerCase().contains(q)) ||
            ((row['tags'] as List?) ?? const [])
                .any((tag) => '$tag'.toLowerCase().contains(q)))
        .toList();
    return ListView(padding: const EdgeInsets.all(20), children: [
      SectionHeader(
          title: 'Documents',
          subtitle: 'Company files and reference materials.',
          icon: Icons.folder_open_rounded,
          tint: AppPalette.cobalt,
          onBack: widget.onBack),
      const SizedBox(height: 12),
      TextField(
          controller: search,
          decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: 'Search name, folder, or tag',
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
            child: Center(child: Text('No company documents found.')))
      else
        ...filtered.map((doc) => Padding(
            padding: const EdgeInsets.only(top: 12),
            child: GlassCard(
                child: ListTile(
              leading:
                  const CircleAvatar(child: Icon(Icons.description_outlined)),
              title:
                  Text(readString(doc['name'], fallback: 'Untitled document')),
              subtitle: Text(
                  '${readString(doc['folder'], fallback: 'General')} · ${readString(doc['uploadedBy'])}\n${((doc['tags'] as List?) ?? const []).join(', ')}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis),
              isThreeLine: true,
              trailing: IconButton(
                  tooltip: 'Open document',
                  icon: const Icon(Icons.open_in_new),
                  onPressed: () async {
                    final messenger = ScaffoldMessenger.of(context);
                    final uri = Uri.tryParse(readString(doc['url']));
                    final opened = uri != null &&
                        await launchUrl(uri,
                            mode: LaunchMode.externalApplication);
                    if (!opened) {
                      if (!mounted) return;
                      messenger.showSnackBar(const SnackBar(
                          content:
                              Text('This document link could not be opened.')));
                    }
                  }),
            )))),
    ]);
  }
}
