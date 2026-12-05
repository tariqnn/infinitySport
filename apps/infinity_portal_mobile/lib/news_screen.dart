import 'dart:async';
import 'package:flutter/material.dart';
import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class NewsScreen extends StatefulWidget {
  const NewsScreen(
      {super.key,
      required this.repository,
      this.refreshVersion = 0,
      this.onBack});
  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;
  @override
  State<NewsScreen> createState() => _NewsScreenState();
}

class _NewsScreenState extends State<NewsScreen> {
  List<JsonMap> items = [];
  bool loading = true;
  String? error;
  @override
  void initState() {
    super.initState();
    unawaited(load());
  }

  @override
  void didUpdateWidget(covariant NewsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) unawaited(load());
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final result = await widget.repository.fetchPortalNews();
      if (mounted) setState(() => items = result);
    } catch (e) {
      if (mounted) setState(() => error = '$e'.replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> edit([JsonMap? item]) async {
    final value = await showDialog<JsonMap>(
        context: context, builder: (_) => _NewsEditor(item: item));
    if (value == null) return;
    try {
      final saved = await widget.repository.saveNewsItem(
          newsId: item == null ? null : readString(item['id']), data: value);
      if (mounted) {
        setState(() =>
            items = [saved, ...items.where((row) => row['id'] != saved['id'])]);
      }
    } catch (e) {
      if (mounted) setState(() => error = '$e'.replaceFirst('Exception: ', ''));
    }
  }

  Future<void> pin(JsonMap item) async {
    final value = item['pinned'] != true;
    try {
      await widget.repository.setNewsPinned(readString(item['id']), value);
      if (mounted) {
        setState(() {
          item['pinned'] = value;
          items.sort((a, b) => (b['pinned'] == true ? 1 : 0)
              .compareTo(a['pinned'] == true ? 1 : 0));
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = '$e'.replaceFirst('Exception: ', ''));
    }
  }

  Future<void> remove(JsonMap item) async {
    final yes = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
                title: const Text('Delete announcement?'),
                content: Text(readString(item['title'])),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: const Text('Cancel')),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: const Text('Delete'))
                ]));
    if (yes != true) return;
    try {
      await widget.repository.deleteNewsItem(readString(item['id']));
      if (mounted) {
        setState(() => items.removeWhere((row) => row['id'] == item['id']));
      }
    } catch (e) {
      if (mounted) setState(() => error = '$e'.replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) =>
      ListView(padding: const EdgeInsets.all(20), children: [
        SectionHeader(
            title: 'News & announcements',
            subtitle: 'Updates shared with your portal team.',
            icon: Icons.campaign_outlined,
            tint: AppPalette.cobalt,
            onBack: widget.onBack),
        Align(
            alignment: Alignment.centerRight,
            child: FilledButton.icon(
                onPressed: () => edit(),
                icon: const Icon(Icons.add),
                label: const Text('Publish'))),
        if (error != null)
          Text(error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error)),
        if (loading)
          const Center(
              child: Padding(
                  padding: EdgeInsets.all(40),
                  child: CircularProgressIndicator()))
        else if (items.isEmpty)
          const GlassCard(
              child:
                  Text('No announcements yet. Publish the first team update.'))
        else
          ...items.map((item) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: GlassCard(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                    Row(children: [
                      Expanded(
                          child: Text(readString(item['title']),
                              style: Theme.of(context).textTheme.titleLarge)),
                      if (item['pinned'] == true) const Icon(Icons.push_pin),
                      PopupMenuButton<String>(
                          onSelected: (value) {
                            if (value == 'edit') edit(item);
                            if (value == 'pin') pin(item);
                            if (value == 'delete') remove(item);
                          },
                          itemBuilder: (_) => [
                                const PopupMenuItem(
                                    value: 'edit', child: Text('Edit')),
                                PopupMenuItem(
                                    value: 'pin',
                                    child: Text(item['pinned'] == true
                                        ? 'Unpin'
                                        : 'Pin')),
                                const PopupMenuItem(
                                    value: 'delete', child: Text('Delete'))
                              ])
                    ]),
                    const SizedBox(height: 8),
                    Text(readString(item['body'])),
                    const SizedBox(height: 10),
                    Text(
                        '${readString(item['author'])} · ${readString(item['createdAt']).split('T').first}',
                        style: Theme.of(context).textTheme.bodySmall),
                    if (item['tags'] is List &&
                        (item['tags'] as List).isNotEmpty)
                      Wrap(
                          spacing: 6,
                          children: (item['tags'] as List)
                              .map((tag) => Chip(label: Text('$tag')))
                              .toList()),
                  ])))),
      ]);
}

class _NewsEditor extends StatefulWidget {
  const _NewsEditor({this.item});
  final JsonMap? item;
  @override
  State<_NewsEditor> createState() => _NewsEditorState();
}

class _NewsEditorState extends State<_NewsEditor> {
  late final title =
      TextEditingController(text: readString(widget.item?['title']));
  late final body =
      TextEditingController(text: readString(widget.item?['body']));
  late final author =
      TextEditingController(text: readString(widget.item?['author']));
  late final tags = TextEditingController(
      text: (widget.item?['tags'] as List? ?? const []).join(', '));
  @override
  void dispose() {
    title.dispose();
    body.dispose();
    author.dispose();
    tags.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text(
            widget.item == null ? 'Publish announcement' : 'Edit announcement'),
        content: SizedBox(
            width: 520,
            child: SingleChildScrollView(
                child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextField(
                  controller: title,
                  maxLength: 180,
                  decoration: const InputDecoration(labelText: 'Title')),
              TextField(
                  controller: body,
                  maxLines: 6,
                  maxLength: 10000,
                  decoration: const InputDecoration(labelText: 'Announcement')),
              TextField(
                  controller: author,
                  maxLength: 120,
                  decoration: const InputDecoration(labelText: 'Author')),
              TextField(
                  controller: tags,
                  decoration: const InputDecoration(
                      labelText: 'Tags', hintText: 'Comma separated')),
            ]))),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () {
                if (title.text.trim().isEmpty ||
                    body.text.trim().isEmpty ||
                    author.text.trim().isEmpty) {
                  return;
                }
                Navigator.pop(context, {
                  'title': title.text.trim(),
                  'body': body.text.trim(),
                  'author': author.text.trim(),
                  'tags': tags.text
                      .split(',')
                      .map((e) => e.trim())
                      .where((e) => e.isNotEmpty)
                      .toList(),
                  'pinned': widget.item?['pinned'] == true
                });
              },
              child: const Text('Save'))
        ],
      );
}
