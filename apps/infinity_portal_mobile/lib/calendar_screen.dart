import 'dart:async';

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class CalendarScreen extends StatefulWidget {
  const CalendarScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  List<JsonMap> _events = const [];
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant CalendarScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) unawaited(_load());
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final events = await widget.repository.fetchCalendarEvents();
      if (mounted) setState(() => _events = events);
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _edit([JsonMap? event]) async {
    final result = await showDialog<JsonMap>(
      context: context,
      builder: (_) => _CalendarEventEditor(event: event),
    );
    if (result == null || !mounted) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final saved = await widget.repository.saveCalendarEvent(
        eventId: event == null ? null : readString(event['id']),
        data: result,
      );
      if (!mounted) return;
      setState(() {
        _events = [
          saved,
          ..._events.where(
              (item) => readString(item['id']) != readString(saved['id'])),
        ]..sort(
            (a, b) => readString(a['date']).compareTo(readString(b['date'])));
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(event == null
                ? 'Event added to shared calendar.'
                : 'Calendar event updated.')),
      );
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _delete(JsonMap event) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete calendar event?'),
        content: Text(
            '“${readString(event['title'], fallback: 'Event')}” will be removed for this company.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Keep event')),
          FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Delete')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await widget.repository.deleteCalendarEvent(readString(event['id']));
      if (!mounted) return;
      setState(() => _events.removeWhere(
          (item) => readString(item['id']) == readString(event['id'])));
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Event deleted.')));
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    }
  }

  String _dateLabel(BuildContext context, String value) {
    final date = DateTime.tryParse(value)?.toLocal();
    if (date == null) return value;
    final localizations = MaterialLocalizations.of(context);
    return '${localizations.formatMediumDate(date)} · ${localizations.formatTimeOfDay(TimeOfDay.fromDateTime(date))}';
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
        itemCount: _events.length + 2,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (context, index) {
          if (index == 0) {
            return Column(
              children: [
                SectionHeader(
                  title: 'Team Calendar',
                  subtitle:
                      'Create and manage company events shared with the portal website.',
                  icon: Icons.calendar_month_rounded,
                  tint: AppPalette.cobalt,
                  onBack: widget.onBack,
                ),
                const SizedBox(height: 12),
                GlassCard(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      const Icon(Icons.sync_rounded, color: AppPalette.success),
                      const SizedBox(width: 10),
                      Expanded(
                          child: Text(
                              '${_events.length} shared event${_events.length == 1 ? '' : 's'}',
                              style: Theme.of(context).textTheme.bodyMedium)),
                      IconButton(
                          tooltip: 'Refresh calendar',
                          onPressed: _loading ? null : _load,
                          icon: const Icon(Icons.refresh_rounded)),
                      const SizedBox(width: 4),
                      FilledButton.icon(
                        onPressed: _saving ? null : () => _edit(),
                        icon: const Icon(Icons.add_rounded),
                        label: const Text('Create event'),
                      ),
                    ],
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  GlassCard(
                    tint: const Color(0xFF321B28),
                    padding: const EdgeInsets.all(14),
                    child: Row(children: [
                      const Icon(Icons.error_outline_rounded,
                          color: AppPalette.danger),
                      const SizedBox(width: 10),
                      Expanded(child: Text(_error!)),
                      IconButton(
                          tooltip: 'Retry',
                          onPressed: _load,
                          icon: const Icon(Icons.refresh_rounded)),
                    ]),
                  ),
                ],
                if (_loading && _events.isEmpty) ...[
                  const SizedBox(height: 12),
                  const LoadingBlock(label: 'Loading calendar…'),
                ],
                if (!_loading && _events.isEmpty && _error == null) ...[
                  const SizedBox(height: 12),
                  GlassCard(
                      child: Center(
                          child: Padding(
                              padding: const EdgeInsets.all(24),
                              child: Text('No calendar events yet.',
                                  style:
                                      Theme.of(context).textTheme.bodyLarge)))),
                ],
              ],
            );
          }
          final eventIndex = index - 1;
          if (eventIndex >= _events.length) return const SizedBox.shrink();
          final event = _events[eventIndex];
          return GlassCard(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(
                      color: AppPalette.cobalt.withValues(alpha: 0.10),
                      borderRadius: BorderRadius.circular(16)),
                  child: const Icon(Icons.event_available_rounded,
                      color: AppPalette.cobalt),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(readString(event['title'], fallback: 'Event'),
                            style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 4),
                        Text(_dateLabel(context, readString(event['date'])),
                            style: Theme.of(context).textTheme.bodySmall),
                        if (readString(event['location']).isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(readString(event['location']),
                              style: Theme.of(context).textTheme.bodySmall),
                        ],
                      ]),
                ),
                IconButton(
                    tooltip: 'Edit event',
                    onPressed: _saving ? null : () => _edit(event),
                    icon: const Icon(Icons.edit_outlined)),
                IconButton(
                    tooltip: 'Delete event',
                    onPressed: _saving ? null : () => _delete(event),
                    icon: const Icon(Icons.delete_outline_rounded,
                        color: AppPalette.danger)),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _CalendarEventEditor extends StatefulWidget {
  const _CalendarEventEditor({this.event});
  final JsonMap? event;

  @override
  State<_CalendarEventEditor> createState() => _CalendarEventEditorState();
}

class _CalendarEventEditorState extends State<_CalendarEventEditor> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _title;
  late final TextEditingController _description;
  late final TextEditingController _location;
  late DateTime _date;
  late String _category;

  static const _categories = <String, String>{
    'general': 'General',
    'training': 'Training',
    'competition': 'Competition',
    'meeting': 'Meeting',
    'maintenance': 'Maintenance',
  };

  @override
  void initState() {
    super.initState();
    final event = widget.event ?? const <String, dynamic>{};
    _title = TextEditingController(text: readString(event['title']));
    _description =
        TextEditingController(text: readString(event['description']));
    _location = TextEditingController(text: readString(event['location']));
    _date = DateTime.tryParse(readString(event['date']))?.toLocal() ??
        DateTime.now().add(const Duration(hours: 1));
    _category = _categories.containsKey(event['category'])
        ? event['category'] as String
        : 'general';
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _location.dispose();
    super.dispose();
  }

  Future<void> _chooseDateTime() async {
    final today = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: _date.isBefore(today) ? today : _date,
      firstDate: DateTime(today.year - 1),
      lastDate: DateTime(today.year + 5),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
        context: context, initialTime: TimeOfDay.fromDateTime(_date));
    if (time == null || !mounted) return;
    setState(() => _date =
        DateTime(date.year, date.month, date.day, time.hour, time.minute));
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop<JsonMap>(context, {
      'title': _title.text.trim(),
      'description': _description.text.trim(),
      'location': _location.text.trim(),
      'date': _date.toIso8601String(),
      'category': _category,
    });
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.event == null
          ? 'Create calendar event'
          : 'Edit calendar event'),
      content: SizedBox(
        width: 520,
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextFormField(
                  controller: _title,
                  maxLength: 180,
                  decoration: const InputDecoration(labelText: 'Event title'),
                  validator: (value) => (value?.trim().isEmpty ?? true)
                      ? 'Enter an event title.'
                      : null),
              const SizedBox(height: 10),
              TextFormField(
                  controller: _description,
                  maxLength: 2000,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Description')),
              const SizedBox(height: 10),
              TextFormField(
                  controller: _location,
                  maxLength: 160,
                  decoration: const InputDecoration(labelText: 'Location')),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _category,
                decoration: const InputDecoration(labelText: 'Category'),
                items: _categories.entries
                    .map((entry) => DropdownMenuItem(
                        value: entry.key, child: Text(entry.value)))
                    .toList(),
                onChanged: (value) =>
                    setState(() => _category = value ?? 'general'),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                height: 52,
                child: OutlinedButton.icon(
                  onPressed: _chooseDateTime,
                  icon: const Icon(Icons.calendar_month_rounded),
                  label: Text(
                      '${MaterialLocalizations.of(context).formatMediumDate(_date)} · ${MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(_date))}'),
                ),
              ),
            ]),
          ),
        ),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel')),
        FilledButton(
            onPressed: _submit,
            child:
                Text(widget.event == null ? 'Create event' : 'Save changes')),
      ],
    );
  }
}
