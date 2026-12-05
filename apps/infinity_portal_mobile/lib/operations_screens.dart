import 'dart:async';

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

// ---------------------------------------------------------------------------
// Member directory
// ---------------------------------------------------------------------------

class MembersScreen extends StatefulWidget {
  const MembersScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<MembersScreen> createState() => _MembersScreenState();
}

class _MembersScreenState extends State<MembersScreen> {
  final _searchController = TextEditingController();
  List<JsonMap> _members = const [];
  bool _loading = true;
  String? _error;
  String _status = 'ALL';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant MembersScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository.fetchMembers();
      if (!mounted) return;
      setState(() => _members = rows);
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _editMember([JsonMap? member]) async {
    final data = await showDialog<JsonMap>(
      context: context,
      builder: (_) => _MemberEditorDialog(member: member),
    );
    if (data == null || !mounted) return;
    try {
      await widget.repository.saveMember(
        memberId: member == null ? null : readString(member['id']),
        data: data,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content:
                Text(member == null ? 'Member created.' : 'Member updated.')),
      );
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(error.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final query = _searchController.text.trim().toLowerCase();
    final rows = _members.where((member) {
      final status =
          readString(member['status'], fallback: 'UNKNOWN').toUpperCase();
      if (_status != 'ALL' && status != _status) return false;
      if (query.isEmpty) return true;
      final searchable = [
        member['name'],
        member['firstName'],
        member['lastName'],
        member['email'],
        member['phone'],
      ].map((value) => readString(value).toLowerCase()).join(' ');
      return searchable.contains(query);
    }).toList(growable: false);
    final activeCount = _members
        .where(
            (member) => readString(member['status']).toUpperCase() == 'ACTIVE')
        .length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
        children: [
          SectionHeader(
            title: 'Members',
            subtitle:
                'Search the live member directory for your portal company.',
            icon: Icons.groups_rounded,
            tint: AppPalette.cobalt,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerRight,
            child: FilledButton.icon(
              onPressed: () => unawaited(_editMember()),
              icon: const Icon(Icons.person_add_alt_1_rounded),
              label: const Text('Add member'),
            ),
          ),
          const SizedBox(height: 16),
          if (_error != null && _members.isEmpty)
            EmptyStateView(
              title: 'Could not load members',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else ...[
            LayoutBuilder(builder: (context, constraints) {
              final columns = constraints.maxWidth >= 900 ? 3 : 2;
              return GridView.count(
                crossAxisCount: columns,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: constraints.maxWidth >= 900 ? 2.8 : 2.15,
                children: [
                  MetricCard(
                      label: 'Members',
                      value: '${_members.length}',
                      icon: Icons.groups_rounded,
                      tint: AppPalette.cobalt),
                  MetricCard(
                      label: 'Active',
                      value: '$activeCount',
                      icon: Icons.verified_user_rounded,
                      tint: AppPalette.success),
                  MetricCard(
                      label: 'Showing',
                      value: '${rows.length}',
                      icon: Icons.filter_alt_rounded,
                      tint: AppPalette.sky),
                ],
              );
            }),
            const SizedBox(height: 14),
            GlassCard(
              padding: const EdgeInsets.all(14),
              child: Column(children: [
                TextField(
                  controller: _searchController,
                  onChanged: (_) => setState(() {}),
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search_rounded),
                    hintText: 'Name, email, or phone',
                    suffixIcon: query.isEmpty
                        ? null
                        : IconButton(
                            tooltip: 'Clear search',
                            onPressed: () {
                              _searchController.clear();
                              setState(() {});
                            },
                            icon: const Icon(Icons.close_rounded),
                          ),
                  ),
                ),
                const SizedBox(height: 12),
                Align(
                  alignment: Alignment.centerLeft,
                  child: Wrap(spacing: 8, children: [
                    for (final status in const [
                      'ALL',
                      'ACTIVE',
                      'INACTIVE',
                      'FROZEN',
                      'EXPIRED'
                    ])
                      ChoiceChip(
                        label: Text(status == 'ALL' ? 'All statuses' : status),
                        selected: _status == status,
                        onSelected: (_) => setState(() => _status = status),
                      ),
                  ]),
                ),
              ]),
            ),
            const SizedBox(height: 12),
            if (_loading && _members.isEmpty)
              const LoadingBlock(label: 'Loading members...')
            else if (rows.isEmpty)
              EmptyStateView(
                title: 'No matching members',
                message: _members.isEmpty
                    ? 'The company member mirror is empty. Refresh after the next portal sync.'
                    : 'Try a different search or status filter.',
                icon: Icons.person_search_rounded,
                actionLabel: _members.isEmpty ? 'Refresh' : null,
                onAction: _members.isEmpty ? () => unawaited(_load()) : null,
              )
            else
              LayoutBuilder(builder: (context, constraints) {
                final columns = constraints.maxWidth >= 1080
                    ? 3
                    : constraints.maxWidth >= 700
                        ? 2
                        : 1;
                return GridView.builder(
                  itemCount: rows.length,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: columns,
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    mainAxisExtent: 190,
                  ),
                  itemBuilder: (context, index) {
                    final row = rows[index];
                    final name = readString(row['name']).isNotEmpty
                        ? readString(row['name'])
                        : '${readString(row['firstName'])} ${readString(row['lastName'])}'
                            .trim();
                    final active =
                        readString(row['status']).toUpperCase() == 'ACTIVE';
                    return GlassCard(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(children: [
                            Expanded(
                                child: Text(
                                    name.isEmpty ? 'Unnamed member' : name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleMedium)),
                            StatusBadge(
                                label: readString(row['status'],
                                    fallback: 'UNKNOWN'),
                                color: active
                                    ? AppPalette.success
                                    : AppPalette.amber),
                            IconButton(
                              tooltip: 'Edit member',
                              onPressed: () => unawaited(_editMember(row)),
                              icon: const Icon(Icons.edit_outlined),
                            ),
                          ]),
                          const Spacer(),
                          if (readString(row['email']).isNotEmpty)
                            DetailLine(
                                label: 'Email',
                                value: readString(row['email'])),
                          if (readString(row['phone']).isNotEmpty)
                            DetailLine(
                                label: 'Phone',
                                value: readString(row['phone'])),
                          if (readString(row['guardianName']).isNotEmpty)
                            DetailLine(
                                label: 'Guardian',
                                value: readString(row['guardianName'])),
                          if (readString(row['notes']).isNotEmpty)
                            Text(readString(row['notes']),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: Theme.of(context).textTheme.bodySmall),
                        ],
                      ),
                    );
                  },
                );
              }),
          ],
        ],
      ),
    );
  }
}

class _MemberEditorDialog extends StatefulWidget {
  const _MemberEditorDialog({this.member});

  final JsonMap? member;

  @override
  State<_MemberEditorDialog> createState() => _MemberEditorDialogState();
}

class _MemberEditorDialogState extends State<_MemberEditorDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _firstName;
  late final TextEditingController _lastName;
  late final TextEditingController _email;
  late final TextEditingController _phone;
  late final TextEditingController _guardianName;
  late final TextEditingController _guardianPhone;
  late final TextEditingController _notes;
  DateTime? _dateOfBirth;
  late String _status;

  @override
  void initState() {
    super.initState();
    final row = widget.member ?? const <String, dynamic>{};
    _firstName = TextEditingController(text: readString(row['firstName']));
    _lastName = TextEditingController(text: readString(row['lastName']));
    _email = TextEditingController(text: readString(row['email']));
    _phone = TextEditingController(text: readString(row['phone']));
    _guardianName =
        TextEditingController(text: readString(row['guardianName']));
    _guardianPhone =
        TextEditingController(text: readString(row['guardianPhone']));
    _notes = TextEditingController(text: readString(row['notes']));
    _dateOfBirth = _parseMemberDate(row['dateOfBirth']);
    _status = readString(row['status'], fallback: 'ACTIVE');
  }

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _email.dispose();
    _phone.dispose();
    _guardianName.dispose();
    _guardianPhone.dispose();
    _notes.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.member != null;
    return AlertDialog(
      title: Text(editing ? 'Edit member' : 'Add member'),
      content: SizedBox(
        width: 560,
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Row(children: [
                Expanded(
                    child: TextFormField(
                        controller: _firstName,
                        decoration:
                            const InputDecoration(labelText: 'First name *'),
                        validator: (value) =>
                            value == null || value.trim().isEmpty
                                ? 'Required'
                                : null)),
                const SizedBox(width: 12),
                Expanded(
                    child: TextFormField(
                        controller: _lastName,
                        decoration:
                            const InputDecoration(labelText: 'Last name *'),
                        validator: (value) =>
                            value == null || value.trim().isEmpty
                                ? 'Required'
                                : null)),
              ]),
              TextFormField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Email'),
                  validator: (value) => value != null &&
                          value.trim().isNotEmpty &&
                          !value.contains('@')
                      ? 'Enter a valid email'
                      : null),
              TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Phone')),
              if (editing)
                DropdownButtonFormField<String>(
                    initialValue: _status,
                    decoration: const InputDecoration(labelText: 'Status'),
                    items: const [
                      DropdownMenuItem(value: 'ACTIVE', child: Text('Active')),
                      DropdownMenuItem(
                          value: 'INACTIVE', child: Text('Inactive')),
                      DropdownMenuItem(value: 'FROZEN', child: Text('Frozen')),
                      DropdownMenuItem(
                          value: 'EXPIRED', child: Text('Expired')),
                    ],
                    onChanged: (value) {
                      if (value != null) setState(() => _status = value);
                    }),
              const SizedBox(height: 8),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.cake_outlined),
                title: const Text('Date of birth'),
                subtitle: Text(_dateOfBirth == null
                    ? 'Not set'
                    : '${_dateOfBirth!.day}/${_dateOfBirth!.month}/${_dateOfBirth!.year}'),
                trailing: IconButton(
                  tooltip: 'Choose date of birth',
                  onPressed: () async {
                    final selected = await showDatePicker(
                      context: context,
                      initialDate: _dateOfBirth ?? DateTime(2010, 1, 1),
                      firstDate: DateTime(1920),
                      lastDate: DateTime.now(),
                    );
                    if (selected != null) {
                      setState(() => _dateOfBirth = selected);
                    }
                  },
                  icon: const Icon(Icons.edit_calendar_rounded),
                ),
              ),
              TextFormField(
                  controller: _guardianName,
                  decoration:
                      const InputDecoration(labelText: 'Guardian name')),
              TextFormField(
                  controller: _guardianPhone,
                  keyboardType: TextInputType.phone,
                  decoration:
                      const InputDecoration(labelText: 'Guardian phone')),
              TextFormField(
                  controller: _notes,
                  minLines: 2,
                  maxLines: 4,
                  decoration: const InputDecoration(labelText: 'Notes')),
            ]),
          ),
        ),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel')),
        FilledButton(
            onPressed: () {
              if (!_formKey.currentState!.validate()) return;
              Navigator.pop(context, <String, dynamic>{
                'firstName': _firstName.text.trim(),
                'lastName': _lastName.text.trim(),
                'email': _email.text.trim(),
                'phone': _phone.text.trim(),
                'status': _status,
                'dateOfBirth': _dateOfBirth?.toUtc().toIso8601String(),
                'guardianName': _guardianName.text.trim(),
                'guardianPhone': _guardianPhone.text.trim(),
                'notes': _notes.text.trim(),
              });
            },
            child: Text(editing ? 'Save changes' : 'Create member')),
      ],
    );
  }
}

DateTime? _parseMemberDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  try {
    final dynamic date = value.toDate();
    if (date is DateTime) return date;
  } catch (_) {}
  return DateTime.tryParse(value.toString());
}

class _DashboardScreenState extends State<DashboardScreen> {
  DashboardStats? _stats;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant DashboardScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final stats = await widget.repository.fetchDashboardStats();
      if (!mounted) return;
      setState(() {
        _stats = stats;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final stats = _stats;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Dashboard',
            subtitle:
                'A quick snapshot of members, coaches, classes, bookings, and open work across the portal.',
            icon: Icons.dashboard_rounded,
            tint: AppPalette.cobalt,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          if (_loading && stats == null)
            const LoadingBlock(label: 'Loading dashboard...')
          else if (_error != null && stats == null)
            EmptyStateView(
              title: 'Could not load dashboard',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (stats == null)
            EmptyStateView(
              title: 'Dashboard not synced yet',
              message:
                  'This company dashboard refreshes automatically. Pull to refresh again shortly.',
              icon: Icons.dashboard_customize_outlined,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else ...[
            if (stats.updatedAt != null) ...[
              Text(
                'Last synced ${_relativeTime(stats.updatedAt!)}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 12),
            ],
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              childAspectRatio: 1.15,
              children: [
                MetricCard(
                  label: 'Members',
                  value: '${stats.totalMembers}',
                  icon: Icons.groups_rounded,
                  tint: AppPalette.cobalt,
                ),
                MetricCard(
                  label: 'Active coaches',
                  value: '${stats.activeCoaches}',
                  icon: Icons.sports_rounded,
                  tint: AppPalette.sky,
                ),
                MetricCard(
                  label: 'Active classes',
                  value: '${stats.activeClasses}',
                  icon: Icons.event_rounded,
                  tint: AppPalette.electric,
                ),
                MetricCard(
                  label: 'Active subscriptions',
                  value: '${stats.activeSubscriptions}',
                  icon: Icons.card_membership_rounded,
                  tint: AppPalette.success,
                ),
                MetricCard(
                  label: 'Pending bookings',
                  value: '${stats.pendingBookings}',
                  icon: Icons.pending_actions_rounded,
                  tint: AppPalette.amber,
                ),
                MetricCard(
                  label: 'Pending invoices',
                  value: '${stats.pendingInvoices}',
                  icon: Icons.receipt_long_rounded,
                  tint: AppPalette.warning,
                ),
                MetricCard(
                  label: 'Open tasks',
                  value: '${stats.openTasks}',
                  icon: Icons.checklist_rounded,
                  tint: AppPalette.cobalt,
                ),
                MetricCard(
                  label: 'Low stock items',
                  value: '${stats.lowInventory}',
                  icon: Icons.inventory_2_rounded,
                  tint: AppPalette.danger,
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Staff tasks
// ---------------------------------------------------------------------------

const _taskStatuses = ['ALL', 'OPEN', 'IN_PROGRESS', 'DONE'];

class StaffTasksScreen extends StatefulWidget {
  const StaffTasksScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<StaffTasksScreen> createState() => _StaffTasksScreenState();
}

class _StaffTasksScreenState extends State<StaffTasksScreen> {
  List<StaffTaskRow> _rows = const [];
  bool _loading = true;
  String? _error;
  String _statusFilter = 'ALL';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant StaffTasksScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows =
          await widget.repository.fetchStaffTasks(status: _statusFilter);
      if (!mounted) return;
      setState(() {
        _rows = rows;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Future<void> _setStatus(StaffTaskRow task, String status) async {
    if (task.status == status) return;
    final messenger = ScaffoldMessenger.of(context);
    try {
      final message = await widget.repository.updateStaffTaskStatus(
        taskId: task.id,
        status: status,
      );
      if (!mounted) return;
      messenger.showSnackBar(SnackBar(content: Text(message)));
      unawaited(_load());
    } catch (error) {
      if (!mounted) return;
      messenger.showSnackBar(
        SnackBar(
          content: Text(error.toString().replaceFirst('Exception: ', '')),
        ),
      );
    }
  }

  Future<void> _deleteTask(StaffTaskRow task) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete staff task?'),
        content:
            Text('“${task.title}” will be removed from the portal task list.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton.tonal(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete task'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await widget.repository.deleteStaffTask(task.id);
      unawaited(_load());
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(error.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Future<void> _openCreateSheet() async {
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (context) => _CreateTaskSheet(repository: widget.repository),
    );
    if (created == true) unawaited(_load());
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final openCount = _rows.where((row) => row.status == 'OPEN').length;
    final inProgressCount =
        _rows.where((row) => row.status == 'IN_PROGRESS').length;
    final doneCount = _rows.where((row) => row.status == 'DONE').length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Staff Tasks',
            subtitle: 'Create and track staff assignments from anywhere.',
            icon: Icons.checklist_rounded,
            tint: AppPalette.cobalt,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          FilledButton.icon(
            onPressed: _openCreateSheet,
            icon: const Icon(Icons.add_rounded),
            label: const Text('New task'),
          ),
          const SizedBox(height: 18),
          SizedBox(
            height: 100,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                SizedBox(
                  width: 140,
                  child: MetricCard(
                    label: 'Open',
                    value: '$openCount',
                    icon: Icons.radio_button_unchecked_rounded,
                    tint: AppPalette.electric,
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 140,
                  child: MetricCard(
                    label: 'In progress',
                    value: '$inProgressCount',
                    icon: Icons.autorenew_rounded,
                    tint: AppPalette.sky,
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 140,
                  child: MetricCard(
                    label: 'Done',
                    value: '$doneCount',
                    icon: Icons.check_circle_rounded,
                    tint: AppPalette.success,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final status in _taskStatuses)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label: Text(_taskStatusLabel(status)),
                      selected: _statusFilter == status,
                      onSelected: (_) {
                        setState(() => _statusFilter = status);
                        unawaited(_load());
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading tasks...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load tasks',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_rows.isEmpty)
            const EmptyStateView(
              title: 'No tasks yet',
              message: 'Tap "New task" to assign the first one.',
              icon: Icons.checklist_rtl_rounded,
            )
          else
            for (final row in _rows) ...[
              _TaskCard(
                row: row,
                onSetStatus: (status) => _setStatus(row, status),
                onDelete: () => unawaited(_deleteTask(row)),
              ),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _TaskCard extends StatelessWidget {
  const _TaskCard({
    required this.row,
    required this.onSetStatus,
    required this.onDelete,
  });

  final StaffTaskRow row;
  final ValueChanged<String> onSetStatus;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(row.title,
                    style: Theme.of(context).textTheme.titleLarge),
              ),
              IconButton(
                tooltip: 'Delete task',
                onPressed: onDelete,
                icon: const Icon(Icons.delete_outline_rounded),
              ),
            ],
          ),
          if ((row.description ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(row.description!,
                style: Theme.of(context).textTheme.bodyMedium),
          ],
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if ((row.assignedTo ?? '').trim().isNotEmpty)
                StatusBadge(label: row.assignedTo!, color: AppPalette.cobalt),
              if ((row.dueDate ?? '').trim().isNotEmpty)
                StatusBadge(
                    label: 'Due ${_date(row.dueDate!)}',
                    color: AppPalette.amber),
            ],
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final status in const ['OPEN', 'IN_PROGRESS', 'DONE'])
                ChoiceChip(
                  label: Text(_taskStatusLabel(status)),
                  selected: row.status == status,
                  onSelected: (_) => onSetStatus(status),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CreateTaskSheet extends StatefulWidget {
  const _CreateTaskSheet({required this.repository});

  final PortalRepository repository;

  @override
  State<_CreateTaskSheet> createState() => _CreateTaskSheetState();
}

class _CreateTaskSheetState extends State<_CreateTaskSheet> {
  final TextEditingController _titleController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();
  final TextEditingController _assignedToController = TextEditingController();
  DateTime? _dueDate;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    _assignedToController.dispose();
    super.dispose();
  }

  Future<void> _pickDueDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _dueDate ?? DateTime.now(),
      firstDate: DateTime.now().subtract(const Duration(days: 1)),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked == null) return;
    setState(() => _dueDate = picked);
  }

  Future<void> _submit() async {
    if (_titleController.text.trim().isEmpty) {
      setState(() => _error = 'Task title is required.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.repository.createStaffTask(
        title: _titleController.text.trim(),
        description: _descriptionController.text.trim().isEmpty
            ? null
            : _descriptionController.text.trim(),
        assignedTo: _assignedToController.text.trim().isEmpty
            ? null
            : _assignedToController.text.trim(),
        dueDate: _dueDate,
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('New task', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 16),
          TextField(
            controller: _titleController,
            decoration: const InputDecoration(labelText: 'Task title'),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _descriptionController,
            maxLines: 3,
            decoration:
                const InputDecoration(labelText: 'Description (optional)'),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _assignedToController,
            decoration:
                const InputDecoration(labelText: 'Assigned to (optional)'),
          ),
          const SizedBox(height: 14),
          OutlinedButton.icon(
            onPressed: _pickDueDate,
            icon: const Icon(Icons.event_rounded),
            label: Text(
              _dueDate == null
                  ? 'Set due date (optional)'
                  : localDateInput(_dueDate!),
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 14),
            Text(
              _error!,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: AppPalette.danger, fontWeight: FontWeight.w700),
            ),
          ],
          const SizedBox(height: 18),
          FilledButton(
            onPressed: _submitting ? null : _submit,
            child: Text(_submitting ? 'Creating...' : 'Create task'),
          ),
        ],
      ),
    );
  }
}

String _taskStatusLabel(String status) {
  switch (status) {
    case 'ALL':
      return 'All';
    case 'OPEN':
      return 'Open';
    case 'IN_PROGRESS':
      return 'In progress';
    case 'DONE':
      return 'Done';
    default:
      return status;
  }
}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

class ClassesScreen extends StatefulWidget {
  const ClassesScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<ClassesScreen> createState() => _ClassesScreenState();
}

class _ClassesScreenState extends State<ClassesScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<ClassRow> _rows = const [];
  List<CoachRow> _coaches = const [];
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String _statusFilter = 'all';
  String _coachFilter = 'all';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant ClassesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<ClassRow> get _filteredRows {
    final query = _searchController.text.trim().toLowerCase();
    return _rows.where((row) {
      final matchesSearch = query.isEmpty ||
          '${row.name} ${row.description ?? ''}'.toLowerCase().contains(query);
      final matchesStatus = _statusFilter == 'all' ||
          row.status.toLowerCase() == _statusFilter.toLowerCase();
      final matchesCoach = _coachFilter == 'all' || row.coachId == _coachFilter;
      return matchesSearch && matchesStatus && matchesCoach;
    }).toList(growable: false);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        widget.repository.fetchClasses(),
        widget.repository.fetchCoaches(),
      ]);
      if (!mounted) return;
      setState(() {
        _rows = results[0] as List<ClassRow>;
        _coaches = results[1] as List<CoachRow>;
        if (_coachFilter != 'all' &&
            !_coaches.any((coach) => coach.id == _coachFilter)) {
          _coachFilter = 'all';
        }
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Future<void> _editClass([ClassRow? row]) async {
    final data = await showModalBottomSheet<JsonMap>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _ClassEditorSheet(row: row, coaches: _coaches),
    );
    if (!mounted || data == null) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.saveClass(classId: row?.id, data: data);
      await _load();
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _enroll(ClassRow row) async {
    List<JsonMap> members;
    try {
      members = await widget.repository.fetchClassMembers();
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString().replaceFirst('Exception: ', '');
        });
      }
      return;
    }
    if (!mounted) return;
    final enrolledIds = row.enrollments.map((entry) => entry.memberId).toSet();
    final memberId = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _ClassEnrollmentSheet(
        members: members,
        enrolledMemberIds: enrolledIds,
      ),
    );
    if (!mounted || memberId == null) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.enrollClassMember(
        classId: row.id,
        memberId: memberId,
      );
      await _load();
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _removeEnrollment(ClassEnrollmentEntry enrollment) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Remove member?'),
        content: Text('Remove ${enrollment.memberName} from this class?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true || enrollment.enrollmentId.isEmpty) {
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.removeClassEnrollment(enrollment.enrollmentId);
      await _load();
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deleteClass(ClassRow row) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete class?'),
        content: Text('Delete ${row.name} and its roster?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete class'),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.deleteClass(row.id);
      await _load();
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final scheduled = _rows.where((row) => row.status == 'SCHEDULED').length;
    final visibleRows = _filteredRows;
    final totalEnrolled =
        _rows.fold<int>(0, (sum, row) => sum + row.enrolledCount);

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Classes',
            subtitle: 'Training class schedule, coaches, and rosters.',
            icon: Icons.event_note_rounded,
            tint: AppPalette.electric,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerRight,
            child: FilledButton.icon(
              onPressed: _saving ? null : () => unawaited(_editClass()),
              icon: const Icon(Icons.add_rounded),
              label: const Text('Create class'),
            ),
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: MetricCard(
                  label: 'Scheduled',
                  value: '$scheduled',
                  icon: Icons.event_available_rounded,
                  tint: AppPalette.electric,
                  subtle: '${_rows.length} total classes',
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: MetricCard(
                  label: 'Enrolled',
                  value: '$totalEnrolled',
                  icon: Icons.groups_rounded,
                  tint: AppPalette.success,
                  subtle: 'Across all classes',
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          GlassCard(
            padding: const EdgeInsets.all(14),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final wide = constraints.maxWidth >= 900;
                final fieldWidth = wide
                    ? (constraints.maxWidth - 24) / 3
                    : constraints.maxWidth;
                return Wrap(
                  spacing: 12,
                  runSpacing: 12,
                  children: [
                    SizedBox(
                      width: fieldWidth,
                      child: TextField(
                        controller: _searchController,
                        onChanged: (_) => setState(() {}),
                        decoration: const InputDecoration(
                          prefixIcon: Icon(Icons.search_rounded),
                          labelText: 'Search by name or description',
                          isDense: true,
                        ),
                      ),
                    ),
                    SizedBox(
                      width: fieldWidth,
                      child: DropdownButtonFormField<String>(
                        initialValue: _statusFilter,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Status',
                          isDense: true,
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'all',
                            child: Text('All status'),
                          ),
                          DropdownMenuItem(
                            value: 'SCHEDULED',
                            child: Text('Scheduled'),
                          ),
                          DropdownMenuItem(
                            value: 'COMPLETED',
                            child: Text('Completed'),
                          ),
                          DropdownMenuItem(
                            value: 'CANCELLED',
                            child: Text('Cancelled'),
                          ),
                        ],
                        onChanged: (value) {
                          if (value != null) {
                            setState(() => _statusFilter = value);
                          }
                        },
                      ),
                    ),
                    SizedBox(
                      width: fieldWidth,
                      child: DropdownButtonFormField<String>(
                        initialValue: _coachFilter,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Coach',
                          isDense: true,
                        ),
                        items: [
                          const DropdownMenuItem(
                            value: 'all',
                            child: Text('All coaches'),
                          ),
                          for (final coach in _coaches)
                            DropdownMenuItem(
                              value: coach.id,
                              child: Text(
                                coach.name,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                        ],
                        onChanged: (value) {
                          if (value != null) {
                            setState(() => _coachFilter = value);
                          }
                        },
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
          const SizedBox(height: 18),
          if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading classes...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load classes',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_rows.isEmpty)
            const EmptyStateView(
              title: 'No classes yet',
              message: 'Classes created on the portal will appear here.',
              icon: Icons.event_busy_outlined,
            )
          else if (visibleRows.isEmpty)
            const EmptyStateView(
              title: 'No classes match',
              message: 'Adjust the search or class filters.',
              icon: Icons.search_off_rounded,
            )
          else
            for (final row in visibleRows) ...[
              _ClassCard(
                row: row,
                onEdit: _saving ? null : () => unawaited(_editClass(row)),
                onDelete: _saving ? null : () => unawaited(_deleteClass(row)),
                onEnroll: _saving ? null : () => unawaited(_enroll(row)),
                onRemoveMember: _saving
                    ? null
                    : (enrollment) => unawaited(_removeEnrollment(enrollment)),
              ),
              const SizedBox(height: 12),
            ],
          if (_saving) const LinearProgressIndicator(),
          if (_error != null && _rows.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                _error!,
                style: const TextStyle(color: AppPalette.danger),
              ),
            ),
        ],
      ),
    );
  }
}

class _ClassCard extends StatelessWidget {
  const _ClassCard({
    required this.row,
    required this.onEdit,
    required this.onDelete,
    required this.onEnroll,
    required this.onRemoveMember,
  });

  final ClassRow row;
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;
  final VoidCallback? onEnroll;
  final ValueChanged<ClassEnrollmentEntry>? onRemoveMember;

  @override
  Widget build(BuildContext context) {
    final statusColor = switch (row.status) {
      'COMPLETED' => AppPalette.success,
      'CANCELLED' => AppPalette.danger,
      _ => AppPalette.sky,
    };

    return GlassCard(
      padding: EdgeInsets.zero,
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.fromLTRB(18, 12, 18, 12),
          childrenPadding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
          title: Text(row.name, style: Theme.of(context).textTheme.titleLarge),
          subtitle: Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusBadge(label: row.status, color: statusColor),
                StatusBadge(
                  label: '${row.enrolledCount}/${row.capacity}',
                  color: row.isFull ? AppPalette.danger : AppPalette.cobalt,
                ),
                if ((row.coachName ?? '').trim().isNotEmpty)
                  StatusBadge(label: row.coachName!, color: AppPalette.amber),
              ],
            ),
          ),
          children: [
            DetailLine(label: 'Starts', value: _dateTime(row.startTime)),
            DetailLine(label: 'Ends', value: _dateTime(row.endTime)),
            if ((row.description ?? '').trim().isNotEmpty)
              DetailLine(label: 'Notes', value: row.description!),
            const SizedBox(height: 8),
            Text('Roster', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            if (row.enrollments.isEmpty)
              Text(
                'No members enrolled yet.',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: AppPalette.ink.withValues(alpha: 0.68),
                    ),
              )
            else
              Column(
                children: [
                  for (final member in row.enrollments)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        children: [
                          Expanded(
                            child: StatusBadge(
                              label: member.memberEmail == null
                                  ? member.memberName
                                  : '${member.memberName} · ${member.memberEmail}',
                              color: AppPalette.success,
                            ),
                          ),
                          if (member.enrollmentId.isNotEmpty)
                            IconButton(
                              tooltip: 'Remove member from class',
                              onPressed: onRemoveMember == null
                                  ? null
                                  : () => onRemoveMember!(member),
                              icon: const Icon(Icons.person_remove_outlined),
                            ),
                        ],
                      ),
                    ),
                ],
              ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                OutlinedButton.icon(
                  onPressed: onEdit,
                  icon: const Icon(Icons.edit_outlined),
                  label: const Text('Edit class'),
                ),
                OutlinedButton.icon(
                  onPressed: onDelete,
                  icon: const Icon(Icons.delete_outline_rounded),
                  label: const Text('Delete class'),
                ),
                FilledButton.tonalIcon(
                  onPressed: row.isFull ? null : onEnroll,
                  icon: const Icon(Icons.person_add_alt_1_rounded),
                  label: Text(row.isFull ? 'Class is full' : 'Enroll member'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _ClassEditorSheet extends StatefulWidget {
  const _ClassEditorSheet({required this.row, required this.coaches});

  final ClassRow? row;
  final List<CoachRow> coaches;

  @override
  State<_ClassEditorSheet> createState() => _ClassEditorSheetState();
}

class _ClassEditorSheetState extends State<_ClassEditorSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _description;
  late final TextEditingController _capacity;
  late DateTime _start;
  late DateTime _end;
  String? _coachId;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    final row = widget.row;
    _name = TextEditingController(text: row?.name ?? '');
    _description = TextEditingController(text: row?.description ?? '');
    _capacity = TextEditingController(
      text: row == null ? '12' : row.capacity.toString(),
    );
    _start = DateTime.tryParse(row?.startTime ?? '')?.toLocal() ??
        now.add(const Duration(days: 1));
    _end = DateTime.tryParse(row?.endTime ?? '')?.toLocal() ??
        _start.add(const Duration(hours: 1));
    _coachId = row?.coachId;
  }

  @override
  void dispose() {
    _name.dispose();
    _description.dispose();
    _capacity.dispose();
    super.dispose();
  }

  Future<DateTime?> _pickDateTime(DateTime value) async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: value,
      firstDate:
          value.isBefore(now) ? value : now.subtract(const Duration(days: 365)),
      lastDate: now.add(const Duration(days: 730)),
    );
    if (date == null || !mounted) return null;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(value),
    );
    if (time == null) return null;
    return DateTime(date.year, date.month, date.day, time.hour, time.minute);
  }

  String _displayDateTime(DateTime value) =>
      '${MaterialLocalizations.of(context).formatMediumDate(value)} · '
      '${MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(value))}';

  @override
  Widget build(BuildContext context) {
    final availableCoaches = widget.coaches.where(
      (coach) => coach.isActive || coach.id == widget.row?.coachId,
    );
    final coachIds = availableCoaches.map((coach) => coach.id).toSet();
    final selectedCoachId = coachIds.contains(_coachId) ? _coachId : null;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        12,
        20,
        20 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: GlassCard(
        blurSigma: 18,
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.row == null ? 'Create class' : 'Edit class',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Class name'),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Enter a class name'
                      : null,
                ),
                TextFormField(
                  controller: _description,
                  decoration: const InputDecoration(labelText: 'Description'),
                  minLines: 1,
                  maxLines: 3,
                ),
                TextFormField(
                  controller: _capacity,
                  decoration: const InputDecoration(labelText: 'Capacity'),
                  keyboardType: TextInputType.number,
                  validator: (value) {
                    final capacity = int.tryParse(value ?? '');
                    return capacity == null || capacity < 1
                        ? 'Capacity must be at least 1'
                        : null;
                  },
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String?>(
                  initialValue: selectedCoachId,
                  decoration: const InputDecoration(labelText: 'Coach'),
                  items: [
                    const DropdownMenuItem<String?>(
                      value: null,
                      child: Text('Unassigned'),
                    ),
                    for (final coach in availableCoaches)
                      DropdownMenuItem<String?>(
                        value: coach.id,
                        child: Text(coach.name),
                      ),
                  ],
                  onChanged: (value) => setState(() => _coachId = value),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () async {
                    final value = await _pickDateTime(_start);
                    if (value != null) setState(() => _start = value);
                  },
                  icon: const Icon(Icons.play_arrow_rounded),
                  label: Text('Starts · ${_displayDateTime(_start)}'),
                ),
                OutlinedButton.icon(
                  onPressed: () async {
                    final value = await _pickDateTime(_end);
                    if (value != null) setState(() => _end = value);
                  },
                  icon: const Icon(Icons.stop_rounded),
                  label: Text('Ends · ${_displayDateTime(_end)}'),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () {
                      if (!(_formKey.currentState?.validate() ?? false)) return;
                      if (!_end.isAfter(_start)) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('End time must be after start time.'),
                          ),
                        );
                        return;
                      }
                      Navigator.of(context).pop(<String, dynamic>{
                        'name': _name.text.trim(),
                        'description': _description.text.trim(),
                        'capacity': int.parse(_capacity.text.trim()),
                        'status': widget.row?.status ?? 'SCHEDULED',
                        'startTime': _start.toUtc().toIso8601String(),
                        'endTime': _end.toUtc().toIso8601String(),
                        if (_coachId != null)
                          'coach': {
                            'connect': {'id': _coachId},
                          }
                        else if (widget.row != null)
                          'coachId': null,
                      });
                    },
                    icon: const Icon(Icons.save_rounded),
                    label: Text(
                        widget.row == null ? 'Create class' : 'Save changes'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ClassEnrollmentSheet extends StatefulWidget {
  const _ClassEnrollmentSheet({
    required this.members,
    required this.enrolledMemberIds,
  });

  final List<JsonMap> members;
  final Set<String> enrolledMemberIds;

  @override
  State<_ClassEnrollmentSheet> createState() => _ClassEnrollmentSheetState();
}

class _ClassEnrollmentSheetState extends State<_ClassEnrollmentSheet> {
  String? _memberId;

  @override
  Widget build(BuildContext context) {
    final available = widget.members
        .where((member) =>
            !widget.enrolledMemberIds.contains(readString(member['id'])))
        .toList(growable: false);
    final availableIds =
        available.map((member) => readString(member['id'])).toSet();
    final selected = availableIds.contains(_memberId) ? _memberId : null;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        12,
        20,
        20 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: GlassCard(
        blurSigma: 18,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Enroll member',
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 14),
            if (available.isEmpty)
              const Text('All current members are already enrolled.')
            else ...[
              DropdownButtonFormField<String>(
                initialValue: selected,
                decoration: const InputDecoration(labelText: 'Member'),
                items: [
                  for (final member in available)
                    DropdownMenuItem(
                      value: readString(member['id']),
                      child: Text(_memberDisplayName(member)),
                    ),
                ],
                onChanged: (value) => setState(() => _memberId = value),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: selected == null
                      ? null
                      : () => Navigator.of(context).pop(selected),
                  icon: const Icon(Icons.person_add_alt_1_rounded),
                  label: const Text('Enroll member'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _memberDisplayName(JsonMap member) {
    final name = [member['firstName'], member['lastName']]
        .map(readString)
        .where((value) => value.isNotEmpty)
        .join(' ');
    final email = readString(member['email']);
    if (name.isEmpty) return email.isEmpty ? 'Member' : email;
    return email.isEmpty ? name : '$name · $email';
  }
}

// ---------------------------------------------------------------------------
// Shop
// ---------------------------------------------------------------------------

class ShopScreen extends StatefulWidget {
  const ShopScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<ShopItemRow> _rows = const [];
  bool _loading = true;
  String? _error;
  bool _saving = false;
  bool _syncing = false;
  String _statusFilter = 'all';
  String _categoryFilter = 'all';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant ShopScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository.fetchShopItems();
      if (!mounted) return;
      setState(() {
        _rows = rows;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Future<void> _editItem([ShopItemRow? item]) async {
    final data = await showDialog<JsonMap>(
      context: context,
      builder: (context) => _ShopItemEditor(item: item),
    );
    if (data == null || !mounted) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final message =
          await widget.repository.saveShopItem(itemId: item?.id, data: data);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
      await _load();
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deleteItem(ShopItemRow item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete shop item?'),
        content: Text('Delete "${item.name}" from the shop catalog?'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel')),
          FilledButton.tonal(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Delete')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final message = await widget.repository.deleteShopItem(item.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
      await _load();
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _publish() async {
    setState(() {
      _syncing = true;
      _error = null;
    });
    try {
      final message = await widget.repository.syncShopItems();
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
      await _load();
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _syncing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final active = _rows.where((row) => row.status == 'ACTIVE').length;
    final featured = _rows.where((row) => row.isFeatured).length;
    final categories = _rows
        .map((row) => row.category)
        .whereType<String>()
        .where((value) => value.trim().isNotEmpty)
        .toSet()
        .toList()
      ..sort();
    final search = _searchController.text.trim().toLowerCase();
    final filtered = _rows.where((row) {
      if (_statusFilter != 'all' && row.status != _statusFilter) return false;
      if (_categoryFilter != 'all' && row.category != _categoryFilter) {
        return false;
      }
      if (search.isEmpty) return true;
      return '${row.name} ${row.category ?? ''} ${row.description ?? ''} ${row.redemptionNote ?? ''}'
          .toLowerCase()
          .contains(search);
    }).toList()
      ..sort((a, b) {
        if (a.isFeatured != b.isFeatured) return a.isFeatured ? -1 : 1;
        final sort = a.sortOrder.compareTo(b.sortOrder);
        return sort == 0 ? a.name.compareTo(b.name) : sort;
      });
    final averageCost = _rows.isEmpty
        ? 0
        : (_rows.fold<int>(0, (sum, row) => sum + row.pointsCost) /
                _rows.length)
            .round();
    final stock =
        _rows.fold<int>(0, (sum, row) => sum + (row.quantityAvailable ?? 0));

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Shop',
            subtitle:
                'Manage the shared reward catalog that appears in the app.',
            icon: Icons.storefront_rounded,
            tint: AppPalette.amber,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          LayoutBuilder(builder: (context, constraints) {
            final columns = constraints.maxWidth >= 920
                ? 4
                : constraints.maxWidth >= 560
                    ? 2
                    : 1;
            const gap = 10.0;
            final width =
                (constraints.maxWidth - gap * (columns - 1)) / columns;
            return Wrap(spacing: gap, runSpacing: gap, children: [
              SizedBox(
                  width: width,
                  child: MetricCard(
                      label: 'Active items',
                      value: '$active',
                      icon: Icons.check_circle_rounded,
                      tint: AppPalette.success,
                      subtle: '${_rows.length} total items')),
              SizedBox(
                  width: width,
                  child: MetricCard(
                      label: 'Featured',
                      value: '$featured',
                      icon: Icons.star_rounded,
                      tint: AppPalette.amber,
                      subtle: 'Highlighted in the shop')),
              SizedBox(
                  width: width,
                  child: MetricCard(
                      label: 'Average points',
                      value: '$averageCost pts',
                      icon: Icons.bolt_rounded,
                      tint: AppPalette.cobalt,
                      subtle: 'Average reward cost')),
              SizedBox(
                  width: width,
                  child: MetricCard(
                      label: 'Tracked stock',
                      value: '$stock',
                      icon: Icons.inventory_2_rounded,
                      tint: AppPalette.forest,
                      subtle: 'Across limited-stock items')),
            ]);
          }),
          const SizedBox(height: 18),
          GlassCard(
              padding: const EdgeInsets.all(14),
              child: Column(children: [
                TextField(
                    controller: _searchController,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                        prefixIcon: Icon(Icons.search_rounded),
                        labelText: 'Search shop items',
                        isDense: true)),
                const SizedBox(height: 10),
                Wrap(spacing: 10, runSpacing: 10, children: [
                  SizedBox(
                      width: 220,
                      child: DropdownButtonFormField<String>(
                          initialValue: _statusFilter,
                          isExpanded: true,
                          decoration: const InputDecoration(
                              labelText: 'Status', isDense: true),
                          items: const [
                            DropdownMenuItem(
                                value: 'all', child: Text('All statuses')),
                            DropdownMenuItem(
                                value: 'ACTIVE', child: Text('Active')),
                            DropdownMenuItem(
                                value: 'SOLD_OUT', child: Text('Sold out')),
                            DropdownMenuItem(
                                value: 'HIDDEN', child: Text('Hidden'))
                          ],
                          onChanged: (value) =>
                              setState(() => _statusFilter = value ?? 'all'))),
                  SizedBox(
                      width: 240,
                      child: DropdownButtonFormField<String>(
                          initialValue: _categoryFilter,
                          isExpanded: true,
                          decoration: const InputDecoration(
                              labelText: 'Category', isDense: true),
                          items: [
                            const DropdownMenuItem(
                                value: 'all', child: Text('All categories')),
                            ...categories.map((value) => DropdownMenuItem(
                                value: value,
                                child: Text(value,
                                    overflow: TextOverflow.ellipsis)))
                          ],
                          onChanged: (value) => setState(
                              () => _categoryFilter = value ?? 'all'))),
                ]),
              ])),
          const SizedBox(height: 12),
          Wrap(
              alignment: WrapAlignment.end,
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                    onPressed: _syncing ? null : () => unawaited(_publish()),
                    icon: _syncing
                        ? const SizedBox.square(
                            dimension: 18,
                            child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.cloud_upload_outlined),
                    label: const Text('Publish to app')),
                FilledButton.icon(
                    onPressed: _saving ? null : () => unawaited(_editItem()),
                    icon: const Icon(Icons.add_rounded),
                    label: const Text('Add shop item')),
              ]),
          if (_error != null) ...[
            const SizedBox(height: 10),
            StatusBadge(label: _error!, color: AppPalette.danger)
          ],
          if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading shop items...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load the shop',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_rows.isEmpty)
            const EmptyStateView(
              title: 'No shop items yet',
              message: 'Items published from the portal shop will appear here.',
              icon: Icons.storefront_outlined,
            )
          else if (filtered.isEmpty)
            const EmptyStateView(
                title: 'No matching items',
                message: 'Adjust the search or catalog filters.',
                icon: Icons.search_off_rounded)
          else
            LayoutBuilder(builder: (context, constraints) {
              final columns = constraints.maxWidth >= 1040 ? 2 : 1;
              const gap = 12.0;
              final width =
                  (constraints.maxWidth - gap * (columns - 1)) / columns;
              return Wrap(spacing: gap, runSpacing: gap, children: [
                for (final row in filtered)
                  SizedBox(
                      width: width,
                      child: _ShopItemCard(
                          row: row,
                          saving: _saving,
                          onEdit: () => unawaited(_editItem(row)),
                          onDelete: () => unawaited(_deleteItem(row))))
              ]);
            }),
        ],
      ),
    );
  }
}

class _ShopItemCard extends StatelessWidget {
  const _ShopItemCard(
      {required this.row,
      required this.saving,
      required this.onEdit,
      required this.onDelete});

  final ShopItemRow row;
  final bool saving;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Row(
                  children: [
                    if (row.isFeatured) ...[
                      const Icon(Icons.star_rounded,
                          color: AppPalette.amber, size: 20),
                      const SizedBox(width: 6),
                    ],
                    Flexible(
                      child: Text(row.name,
                          style: Theme.of(context).textTheme.titleLarge),
                    ),
                  ],
                ),
              ),
              StatusBadge(
                label: row.isSoldOut ? 'Sold out' : row.status,
                color: row.isSoldOut
                    ? AppPalette.danger
                    : row.status == 'HIDDEN'
                        ? AppPalette.ink
                        : AppPalette.success,
              ),
              PopupMenuButton<String>(
                  enabled: !saving,
                  onSelected: (value) =>
                      value == 'edit' ? onEdit() : onDelete(),
                  itemBuilder: (context) => const [
                        PopupMenuItem(value: 'edit', child: Text('Edit')),
                        PopupMenuItem(value: 'delete', child: Text('Delete'))
                      ]),
            ],
          ),
          if ((row.description ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(row.description!,
                style: Theme.of(context).textTheme.bodyMedium),
          ],
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              StatusBadge(
                  label: '${row.pointsCost} pts', color: AppPalette.cobalt),
              if ((row.category ?? '').trim().isNotEmpty)
                StatusBadge(label: row.category!, color: AppPalette.sky),
              StatusBadge(
                label: row.quantityAvailable == null
                    ? 'Unlimited stock'
                    : '${row.quantityAvailable} in stock',
                color: AppPalette.amber,
              ),
              StatusBadge(
                  label: 'Order ${row.sortOrder}', color: AppPalette.ink),
            ],
          ),
        ],
      ),
    );
  }
}

class _ShopItemEditor extends StatefulWidget {
  const _ShopItemEditor({this.item});

  final ShopItemRow? item;

  @override
  State<_ShopItemEditor> createState() => _ShopItemEditorState();
}

class _ShopItemEditorState extends State<_ShopItemEditor> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.item?.name ?? '');
  late final _category =
      TextEditingController(text: widget.item?.category ?? '');
  late final _description =
      TextEditingController(text: widget.item?.description ?? '');
  late final _imageUrl =
      TextEditingController(text: widget.item?.imageUrl ?? '');
  late final _points =
      TextEditingController(text: '${widget.item?.pointsCost ?? 1}');
  late final _quantity = TextEditingController(
      text: widget.item?.quantityAvailable?.toString() ?? '');
  late final _redemptionNote =
      TextEditingController(text: widget.item?.redemptionNote ?? '');
  late final _sortOrder =
      TextEditingController(text: '${widget.item?.sortOrder ?? 0}');
  late String _status = widget.item?.status ?? 'ACTIVE';
  late bool _featured = widget.item?.isFeatured ?? false;

  @override
  void dispose() {
    for (final controller in [
      _name,
      _category,
      _description,
      _imageUrl,
      _points,
      _quantity,
      _redemptionNote,
      _sortOrder
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  void _save() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop<JsonMap>(context, {
      'name': _name.text.trim(),
      'category': _category.text.trim().isEmpty ? null : _category.text.trim(),
      'description':
          _description.text.trim().isEmpty ? null : _description.text.trim(),
      'imageUrl': _imageUrl.text.trim().isEmpty ? null : _imageUrl.text.trim(),
      'pointsCost': int.parse(_points.text.trim()),
      'quantityAvailable': _quantity.text.trim().isEmpty
          ? null
          : int.parse(_quantity.text.trim()),
      'status': _status,
      'isFeatured': _featured,
      'redemptionNote': _redemptionNote.text.trim().isEmpty
          ? null
          : _redemptionNote.text.trim(),
      'sortOrder': int.tryParse(_sortOrder.text.trim()) ?? 0,
    });
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text(widget.item == null ? 'Add Shop Item' : 'Edit Shop Item'),
        content: SizedBox(
          width: 520,
          child: SingleChildScrollView(
            child: Form(
              key: _formKey,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                TextFormField(
                    controller: _name,
                    maxLength: 160,
                    decoration: const InputDecoration(labelText: 'Item name'),
                    validator: (value) => value == null || value.trim().isEmpty
                        ? 'Item name is required.'
                        : null),
                TextFormField(
                    controller: _category,
                    maxLength: 160,
                    decoration: const InputDecoration(labelText: 'Category')),
                TextFormField(
                    controller: _description,
                    maxLength: 2000,
                    maxLines: 3,
                    decoration:
                        const InputDecoration(labelText: 'Description')),
                TextFormField(
                    controller: _imageUrl,
                    maxLength: 2048,
                    keyboardType: TextInputType.url,
                    decoration:
                        const InputDecoration(labelText: 'Image URL (HTTPS)')),
                Row(children: [
                  Expanded(
                      child: TextFormField(
                          controller: _points,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                              labelText: 'Points required'),
                          validator: (value) {
                            final number = int.tryParse(value ?? '');
                            return number == null || number <= 0
                                ? 'Enter points greater than 0.'
                                : null;
                          })),
                  const SizedBox(width: 10),
                  Expanded(
                      child: TextFormField(
                          controller: _quantity,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                              labelText: 'Quantity (blank = unlimited)'),
                          validator: (value) {
                            if (value == null || value.trim().isEmpty) {
                              return null;
                            }
                            final number = int.tryParse(value);
                            return number == null || number < 0
                                ? 'Enter 0 or a positive number.'
                                : null;
                          })),
                ]),
                DropdownButtonFormField<String>(
                    initialValue: _status,
                    decoration: const InputDecoration(labelText: 'Status'),
                    items: const [
                      DropdownMenuItem(value: 'ACTIVE', child: Text('Active')),
                      DropdownMenuItem(
                          value: 'SOLD_OUT', child: Text('Sold out')),
                      DropdownMenuItem(value: 'HIDDEN', child: Text('Hidden'))
                    ],
                    onChanged: (value) =>
                        setState(() => _status = value ?? _status)),
                TextFormField(
                    controller: _sortOrder,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Sort order'),
                    validator: (value) {
                      final number = int.tryParse(value ?? '');
                      return number == null || number < 0
                          ? 'Enter zero or a positive number.'
                          : null;
                    }),
                TextFormField(
                    controller: _redemptionNote,
                    maxLength: 2000,
                    maxLines: 2,
                    decoration:
                        const InputDecoration(labelText: 'Redemption note')),
                CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _featured,
                    onChanged: (value) =>
                        setState(() => _featured = value ?? false),
                    title: const Text('Feature this item in the shop')),
              ]),
            ),
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(onPressed: _save, child: const Text('Save item'))
        ],
      );
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

const _inventoryStatuses = [
  'ALL',
  'AVAILABLE',
  'LOW',
  'OUT_OF_STOCK',
  'RETIRED'
];

class InventoryScreen extends StatefulWidget {
  const InventoryScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<InventoryScreen> createState() => _InventoryScreenState();
}

class _InventoryScreenState extends State<InventoryScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<InventoryItemRow> _rows = const [];
  bool _loading = true;
  String? _error;
  String _statusFilter = 'ALL';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant InventoryScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows =
          await widget.repository.fetchInventory(status: _statusFilter);
      if (!mounted) return;
      setState(() {
        _rows = rows;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Future<void> _adjust(InventoryItemRow item, int delta) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final message = await widget.repository.adjustInventoryQuantity(
        itemId: item.id,
        delta: delta,
      );
      if (!mounted) return;
      messenger.showSnackBar(SnackBar(content: Text(message)));
      unawaited(_load());
    } catch (error) {
      if (!mounted) return;
      messenger.showSnackBar(
        SnackBar(
          content: Text(error.toString().replaceFirst('Exception: ', '')),
        ),
      );
    }
  }

  Future<void> _saveItem([InventoryItemRow? item]) async {
    final data = await showDialog<JsonMap>(
      context: context,
      builder: (_) => _InventoryEditorDialog(item: item),
    );
    if (data == null || !mounted) return;
    try {
      await widget.repository.saveInventoryItem(itemId: item?.id, data: data);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(item == null
                ? 'Inventory item created.'
                : 'Inventory item updated.')),
      );
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(error.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Future<void> _deleteItem(InventoryItemRow item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete inventory item?'),
        content:
            Text('“${item.name}” will be removed from the shared inventory.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel')),
          FilledButton.tonal(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Delete')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await widget.repository.deleteInventoryItem(item.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Inventory item deleted.')));
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
            content: Text(error.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  List<InventoryItemRow> get _filteredRows {
    final term = _searchController.text.trim().toLowerCase();
    if (term.isEmpty) return _rows;
    return _rows.where((row) {
      final haystack = [
        row.name,
        row.category ?? '',
        row.location ?? '',
      ].join(' ').toLowerCase();
      return haystack.contains(term);
    }).toList(growable: false);
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final rows = _filteredRows;
    final lowOrOut = _rows
        .where((row) => row.status == 'LOW' || row.status == 'OUT_OF_STOCK')
        .length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Inventory',
            subtitle:
                'Facility equipment and supplies with quick stock adjustments.',
            icon: Icons.inventory_2_rounded,
            tint: AppPalette.forest,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerRight,
            child: FilledButton.icon(
              onPressed: () => unawaited(_saveItem()),
              icon: const Icon(Icons.add_box_rounded),
              label: const Text('Add item'),
            ),
          ),
          const SizedBox(height: 18),
          TextField(
            controller: _searchController,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded),
              hintText: 'Search item, category, or location',
              suffixIcon: _searchController.text.isEmpty
                  ? null
                  : IconButton(
                      onPressed: () {
                        _searchController.clear();
                        setState(() {});
                      },
                      icon: const Icon(Icons.close_rounded),
                    ),
            ),
          ),
          const SizedBox(height: 18),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final status in _inventoryStatuses)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label: Text(_inventoryStatusLabel(status)),
                      selected: _statusFilter == status,
                      onSelected: (_) {
                        setState(() => _statusFilter = status);
                        unawaited(_load());
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text(
            '$lowOrOut item(s) low or out of stock',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 18),
          if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading inventory...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load inventory',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (rows.isEmpty)
            const EmptyStateView(
              title: 'No inventory items',
              message: 'Items created on the portal will appear here.',
              icon: Icons.inventory_outlined,
            )
          else
            for (final row in rows) ...[
              _InventoryCard(
                  row: row,
                  onAdjust: (delta) => _adjust(row, delta),
                  onEdit: () => unawaited(_saveItem(row)),
                  onDelete: () => unawaited(_deleteItem(row))),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _InventoryCard extends StatelessWidget {
  const _InventoryCard(
      {required this.row,
      required this.onAdjust,
      required this.onEdit,
      required this.onDelete});

  final InventoryItemRow row;
  final ValueChanged<int> onAdjust;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final statusColor = switch (row.status) {
      'LOW' => AppPalette.warning,
      'OUT_OF_STOCK' => AppPalette.danger,
      'RETIRED' => AppPalette.ink,
      _ => AppPalette.success,
    };

    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(row.name,
                    style: Theme.of(context).textTheme.titleLarge),
              ),
              StatusBadge(label: row.status, color: statusColor),
              const SizedBox(width: 6),
              IconButton(
                tooltip: 'Edit item',
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined),
              ),
              IconButton(
                tooltip: 'Delete item',
                onPressed: onDelete,
                icon: const Icon(Icons.delete_outline_rounded),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if ((row.category ?? '').trim().isNotEmpty)
                StatusBadge(label: row.category!, color: AppPalette.sky),
              if ((row.location ?? '').trim().isNotEmpty)
                StatusBadge(label: row.location!, color: AppPalette.cobalt),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              IconButton.filledTonal(
                onPressed: row.quantity <= 0 ? null : () => onAdjust(-1),
                icon: const Icon(Icons.remove_rounded),
              ),
              Expanded(
                child: Center(
                  child: Text(
                    '${row.quantity}',
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                ),
              ),
              IconButton.filledTonal(
                onPressed: () => onAdjust(1),
                icon: const Icon(Icons.add_rounded),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _InventoryEditorDialog extends StatefulWidget {
  const _InventoryEditorDialog({this.item});

  final InventoryItemRow? item;

  @override
  State<_InventoryEditorDialog> createState() => _InventoryEditorDialogState();
}

class _InventoryEditorDialogState extends State<_InventoryEditorDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _category;
  late final TextEditingController _quantity;
  late final TextEditingController _location;
  late final TextEditingController _notes;
  late String _status;

  @override
  void initState() {
    super.initState();
    final item = widget.item;
    _name = TextEditingController(text: item?.name ?? '');
    _category = TextEditingController(text: item?.category ?? '');
    _quantity = TextEditingController(text: '${item?.quantity ?? 0}');
    _location = TextEditingController(text: item?.location ?? '');
    _notes = TextEditingController(text: item?.notes ?? '');
    _status = item?.status ?? 'AVAILABLE';
  }

  @override
  void dispose() {
    _name.dispose();
    _category.dispose();
    _quantity.dispose();
    _location.dispose();
    _notes.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.item != null;
    return AlertDialog(
      title: Text(editing ? 'Edit inventory item' : 'Add inventory item'),
      content: SizedBox(
        width: 520,
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextFormField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Item name *'),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Enter an item name'
                      : null),
              TextFormField(
                  controller: _category,
                  decoration: const InputDecoration(labelText: 'Category')),
              TextFormField(
                  controller: _quantity,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Quantity *'),
                  validator: (value) {
                    final quantity = int.tryParse(value ?? '');
                    return quantity == null || quantity < 0
                        ? 'Enter zero or a positive whole number'
                        : null;
                  }),
              DropdownButtonFormField<String>(
                initialValue: _status,
                decoration: const InputDecoration(labelText: 'Status'),
                items: const [
                  DropdownMenuItem(
                      value: 'AVAILABLE', child: Text('Available')),
                  DropdownMenuItem(value: 'LOW', child: Text('Low stock')),
                  DropdownMenuItem(
                      value: 'OUT_OF_STOCK', child: Text('Out of stock')),
                  DropdownMenuItem(value: 'RETIRED', child: Text('Retired')),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => _status = value);
                },
              ),
              TextFormField(
                  controller: _location,
                  decoration: const InputDecoration(labelText: 'Location')),
              TextFormField(
                  controller: _notes,
                  minLines: 2,
                  maxLines: 4,
                  decoration: const InputDecoration(labelText: 'Notes')),
            ]),
          ),
        ),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel')),
        FilledButton(
            onPressed: () {
              if (!_formKey.currentState!.validate()) return;
              Navigator.pop(context, <String, dynamic>{
                'name': _name.text.trim(),
                'category': _category.text.trim(),
                'quantity': int.parse(_quantity.text.trim()),
                'location': _location.text.trim(),
                'status': _status,
                'notes': _notes.text.trim(),
              });
            },
            child: Text(editing ? 'Save changes' : 'Create item')),
      ],
    );
  }
}

String _inventoryStatusLabel(String value) {
  switch (value) {
    case 'ALL':
      return 'All';
    case 'AVAILABLE':
      return 'Available';
    case 'LOW':
      return 'Low';
    case 'OUT_OF_STOCK':
      return 'Out of stock';
    case 'RETIRED':
      return 'Retired';
    default:
      return value;
  }
}

// ---------------------------------------------------------------------------
// 3x3 Teams (event teams)
// ---------------------------------------------------------------------------

class EventTeamsScreen extends StatefulWidget {
  const EventTeamsScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<EventTeamsScreen> createState() => _EventTeamsScreenState();
}

class _EventTeamsScreenState extends State<EventTeamsScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<CompetitionRegistrationRow> _teams = const [];
  bool _loading = true;
  String? _error;
  String _divisionFilter = 'ALL';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant EventTeamsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository
          .fetchCompetitions(CompetitionFilters.initial());
      if (!mounted) return;
      setState(() {
        _teams = rows.where((row) => row.isEventTeam).toList(growable: false);
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  List<String> get _divisions => [
        'ALL',
        ..._teams.map((row) => row.competitionType).toSet().toList()..sort(),
      ];

  List<CompetitionRegistrationRow> get _filteredTeams {
    final term = _searchController.text.trim().toLowerCase();
    return _teams.where((row) {
      if (_divisionFilter != 'ALL' && row.competitionType != _divisionFilter) {
        return false;
      }
      if (term.isEmpty) return true;
      final haystack = [
        row.displayName,
        row.eventTitle ?? '',
        ...row.roster.map((player) => player.name),
      ].join(' ').toLowerCase();
      return haystack.contains(term);
    }).toList(growable: false);
  }

  Map<String, List<CompetitionRegistrationRow>> _groupByEvent(
    List<CompetitionRegistrationRow> rows,
  ) {
    final grouped = <String, List<CompetitionRegistrationRow>>{};
    for (final row in rows) {
      final key = (row.eventTitle ?? '').trim().isEmpty
          ? 'Untitled event'
          : row.eventTitle!.trim();
      grouped.putIfAbsent(key, () => []).add(row);
    }
    return grouped;
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final rows = _filteredTeams;
    final grouped = _groupByEvent(rows);
    final totalPlayers =
        rows.fold<int>(0, (sum, row) => sum + row.roster.length);
    final paidTeams = rows.where((row) => row.isPaid).length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: '3x3 Teams',
            subtitle: 'Tournament team rosters grouped by event.',
            icon: Icons.groups_2_rounded,
            tint: AppPalette.cobalt,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          TextField(
            controller: _searchController,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded),
              hintText: 'Search team, event, or player',
              suffixIcon: _searchController.text.isEmpty
                  ? null
                  : IconButton(
                      onPressed: () {
                        _searchController.clear();
                        setState(() {});
                      },
                      icon: const Icon(Icons.close_rounded),
                    ),
            ),
          ),
          const SizedBox(height: 18),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final division in _divisions)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label:
                          Text(division == 'ALL' ? 'All divisions' : division),
                      selected: _divisionFilter == division,
                      onSelected: (_) {
                        setState(() => _divisionFilter = division);
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          SizedBox(
            height: 100,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                SizedBox(
                  width: 140,
                  child: MetricCard(
                    label: 'Teams',
                    value: '${rows.length}',
                    icon: Icons.groups_2_rounded,
                    tint: AppPalette.cobalt,
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 140,
                  child: MetricCard(
                    label: 'Players',
                    value: '$totalPlayers',
                    icon: Icons.person_rounded,
                    tint: AppPalette.sky,
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 140,
                  child: MetricCard(
                    label: 'Paid',
                    value: '$paidTeams',
                    icon: Icons.check_circle_rounded,
                    tint: AppPalette.success,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          if (_loading && _teams.isEmpty)
            const LoadingBlock(label: 'Loading teams...')
          else if (_error != null && _teams.isEmpty)
            EmptyStateView(
              title: 'Could not load teams',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (rows.isEmpty)
            const EmptyStateView(
              title: 'No 3x3 teams found',
              message: 'Teams registered for an event will appear here.',
              icon: Icons.groups_outlined,
            )
          else
            for (final entry in grouped.entries) ...[
              Padding(
                padding: const EdgeInsets.only(bottom: 10, top: 4),
                child: Text(
                  entry.key,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              for (final team in entry.value) ...[
                _TeamCard(row: team),
                const SizedBox(height: 12),
              ],
            ],
        ],
      ),
    );
  }
}

class _TeamCard extends StatelessWidget {
  const _TeamCard({required this.row});

  final CompetitionRegistrationRow row;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(row.displayName,
                    style: Theme.of(context).textTheme.titleLarge),
              ),
              StatusBadge(
                label: row.isPaid ? 'Paid' : 'Unpaid',
                color: row.isPaid ? AppPalette.success : AppPalette.danger,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              StatusBadge(label: row.competitionType, color: AppPalette.cobalt),
              if ((row.customerPhone ?? '').trim().isNotEmpty)
                StatusBadge(label: row.customerPhone!, color: AppPalette.sky),
              StatusBadge(
                  label: '${row.roster.length} players',
                  color: AppPalette.amber),
            ],
          ),
          const SizedBox(height: 14),
          Text('Roster', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          if (row.roster.isEmpty)
            Text(
              'No players recorded.',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: AppPalette.ink.withValues(alpha: 0.68),
                  ),
            )
          else
            Column(
              children: [
                for (final player in row.roster)
                  DetailLine(
                    label: player.name,
                    value: _playerDetail(player),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

String _playerDetail(TeamPlayer player) {
  final parts = [
    if (player.age != null) 'Age ${player.age}',
    if ((player.jerseySize ?? '').trim().isNotEmpty)
      'Jersey ${player.jerseySize}',
  ];
  return parts.isEmpty ? '—' : parts.join(' · ');
}

String _date(String value) {
  final date = DateTime.tryParse(value)?.toLocal();
  if (date == null) return value.isEmpty ? 'Not recorded' : value;
  return '${date.day}/${date.month}/${date.year}';
}

String _dateTime(String value) {
  final date = DateTime.tryParse(value)?.toLocal();
  if (date == null) return value.isEmpty ? 'Not recorded' : value;
  final hour = date.hour.toString().padLeft(2, '0');
  final minute = date.minute.toString().padLeft(2, '0');
  return '${date.day}/${date.month}/${date.year} $hour:$minute';
}

String _relativeTime(String iso) {
  final date = DateTime.tryParse(iso)?.toLocal();
  if (date == null) return iso;
  final diff = DateTime.now().difference(date);
  if (diff.inMinutes < 1) return 'just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
  if (diff.inHours < 24) return '${diff.inHours}h ago';
  return '${diff.inDays}d ago';
}
