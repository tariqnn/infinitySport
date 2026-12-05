import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

typedef _Salary = ({
  String id,
  String name,
  String email,
  String code,
  String position,
  String department,
  String month,
  double gross,
  double deductions,
  String status,
  String method,
  String payDate,
  String notes,
});

_Salary _salaryFromJson(JsonMap row) => (
      id: readString(row['id']),
      name: readString(row['employeeName']),
      email: readString(row['email']),
      code: readString(row['employeeCode']),
      position: readString(row['position']),
      department: readString(row['department']),
      month: readString(row['month']),
      gross: readDouble(row['gross']),
      deductions: readDouble(row['deductions']),
      status: readString(row['status'], fallback: 'Draft'),
      method: readString(row['paymentMethod'], fallback: 'Bank Transfer'),
      payDate: readString(row['payDate']),
      notes: readString(row['notes']),
    );

JsonMap _salaryToJson(_Salary row) => {
      'id': row.id,
      'employeeName': row.name,
      'email': row.email,
      'employeeCode': row.code,
      'position': row.position,
      'department': row.department,
      'month': row.month,
      'gross': row.gross,
      'deductions': row.deductions,
      'netSalary': row.gross - row.deductions,
      'status': row.status,
      'paymentMethod': row.method,
      'payDate': row.payDate,
      'notes': row.notes,
    };

String _currentPayrollMonth() {
  final now = DateTime.now();
  return '${now.year}-${now.month.toString().padLeft(2, '0')}';
}

class SalariesScreen extends StatefulWidget {
  const SalariesScreen(
      {super.key,
      required this.repository,
      this.refreshVersion = 0,
      this.onBack});

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<SalariesScreen> createState() => _SalariesScreenState();
}

class _SalariesScreenState extends State<SalariesScreen> {
  final _search = TextEditingController();
  List<_Salary> _rows = [];
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String _status = 'All statuses';
  String _month = 'All months';
  String _department = 'All departments';
  int _page = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant SalariesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository.fetchSalaryRows();
      if (!mounted) return;
      setState(() => _rows = rows.map(_salaryFromJson).toList(growable: true));
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  String _money(num amount) => '\$${amount.toStringAsFixed(2)}';

  String _monthLabel(String month) {
    final parts = month.split('-');
    if (parts.length != 2) return month;
    const names = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec'
    ];
    final number = int.tryParse(parts[1]);
    return number == null || number < 1 || number > 12
        ? month
        : '${names[number - 1]} ${parts[0]}';
  }

  List<String> get _months => _rows.map((row) => row.month).toSet().toList()
    ..sort((a, b) => b.compareTo(a));
  List<String> get _departments =>
      _rows.map((row) => row.department).toSet().toList()..sort();

  List<_Salary> get _filtered {
    final query = _search.text.trim().toLowerCase();
    return _rows.where((row) {
      final matchesQuery = query.isEmpty ||
          '${row.name} ${row.email} ${row.position}'
              .toLowerCase()
              .contains(query);
      return matchesQuery &&
          (_status == 'All statuses' || row.status == _status) &&
          (_department == 'All departments' || row.department == _department) &&
          (_month == 'All months' || row.month == _month);
    }).toList();
  }

  Future<void> _edit([_Salary? existing]) async {
    final edited = await showDialog<_Salary>(
      context: context,
      builder: (context) => _SalaryEditor(initial: existing),
    );
    if (edited == null || !mounted) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final saved = _salaryFromJson(
        await widget.repository.saveSalaryRow(_salaryToJson(edited)),
      );
      if (!mounted) return;
      setState(() {
        final index = _rows.indexWhere((row) => row.id == saved.id);
        if (index < 0) {
          _rows.insert(0, saved);
        } else {
          _rows[index] = saved;
        }
        _page = 0;
      });
    } catch (error) {
      if (mounted) {
        setState(
            () => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _details(_Salary row) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _SalaryDetails(
        row: row,
        money: _money,
        monthLabel: _monthLabel,
        onEdit: () {
          Navigator.pop(context);
          _edit(row);
        },
      ),
    );
  }

  Future<void> _runPayroll() async {
    final monthController = TextEditingController(
        text: _month == 'All months' ? _currentPayrollMonth() : _month);
    final dateController = TextEditingController();
    var method = 'Bank Transfer';
    var includeDraft = false;
    final result = await showDialog<
        ({String month, String date, String method, bool drafts})>(
      context: context,
      builder: (context) => StatefulBuilder(builder: (context, refresh) {
        final candidates = _rows
            .where((row) =>
                row.month == monthController.text &&
                row.status != 'Paid' &&
                (row.status != 'Draft' || includeDraft))
            .toList();
        final total = candidates.fold<double>(
            0, (sum, row) => sum + row.gross - row.deductions);
        return AlertDialog(
          title: const Text('Run Payroll'),
          content: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextFormField(
                controller: monthController,
                decoration:
                    const InputDecoration(labelText: 'Payroll month (YYYY-MM)'),
                onChanged: (_) => refresh(() {})),
            TextFormField(
                controller: dateController,
                decoration: const InputDecoration(
                    labelText: 'Payment date (YYYY-MM-DD)'),
                onChanged: (_) => refresh(() {})),
            DropdownButtonFormField<String>(
                initialValue: method,
                decoration: const InputDecoration(labelText: 'Payment method'),
                items: const ['Bank Transfer', 'Cash', 'Wallet']
                    .map((v) => DropdownMenuItem(value: v, child: Text(v)))
                    .toList(),
                onChanged: (v) => refresh(() => method = v ?? method)),
            CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Include draft salary entries'),
                value: includeDraft,
                onChanged: (v) => refresh(() => includeDraft = v ?? false)),
            const SizedBox(height: 8),
            Text(
                'Payroll preview · ${_money(total)} for ${candidates.length} records',
                style: Theme.of(context).textTheme.titleMedium),
          ])),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: dateController.text.isEmpty || candidates.isEmpty
                    ? null
                    : () => Navigator.pop(context, (
                          month: monthController.text,
                          date: dateController.text,
                          method: method,
                          drafts: includeDraft
                        )),
                child: const Text('Execute Payroll'))
          ],
        );
      }),
    );
    monthController.dispose();
    dateController.dispose();
    if (result == null || !mounted) return;
    setState(() => _saving = true);
    try {
      await widget.repository.runSalaryPayroll(
        month: result.month,
        date: result.date,
        method: result.method,
        includeDraft: result.drafts,
      );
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
    final rows = _filtered;
    final pages = (rows.length / 4).ceil().clamp(1, 999);
    if (_page >= pages) _page = pages - 1;
    final visible = rows.skip(_page * 4).take(4).toList();
    final net =
        rows.fold<double>(0, (sum, row) => sum + row.gross - row.deductions);
    final pending = rows
        .where((row) => row.status == 'Pending' || row.status == 'Approved')
        .fold<double>(0, (sum, row) => sum + row.gross - row.deductions);
    final paid = rows.where((row) => row.status == 'Paid').length;
    final average = rows.isEmpty ? 0.0 : net / rows.length;
    final progress = rows.isEmpty ? 0 : (paid / rows.length * 100).round();
    return ListView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
      children: [
        SectionHeader(
            title: 'Salaries',
            subtitle:
                'Manage and audit employee payroll for the current fiscal period.',
            icon: Icons.payments_rounded,
            tint: AppPalette.forest,
            onBack: widget.onBack),
        const SizedBox(height: 12),
        GlassCard(
          padding: const EdgeInsets.all(14),
          child: Row(children: [
            const Icon(Icons.sync_rounded, color: AppPalette.success),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Shared payroll records sync with the staff portal.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
            IconButton(
              tooltip: 'Refresh salaries',
              onPressed: _loading ? null : _load,
              icon: const Icon(Icons.refresh_rounded),
            ),
            OutlinedButton.icon(
              onPressed: _saving ? null : _runPayroll,
              icon: const Icon(Icons.payments_rounded),
              label: const Text('Run Payroll'),
            ),
          ]),
        ),
        const SizedBox(height: 12),
        LayoutBuilder(builder: (context, constraints) {
          final columns = constraints.maxWidth >= 920
              ? 4
              : constraints.maxWidth >= 560
                  ? 2
                  : 1;
          const gap = 10.0;
          final width = (constraints.maxWidth - gap * (columns - 1)) / columns;
          final cards = [
            (
              'Total Net',
              _money(net),
              '+4.2% vs last month',
              Icons.account_balance_wallet_rounded,
              AppPalette.cobalt
            ),
            (
              'Pending',
              _money(pending),
              '${rows.where((r) => r.status != 'Paid').length} entries awaiting approval',
              Icons.schedule_rounded,
              AppPalette.amber
            ),
            (
              'Paid Employees',
              '$paid',
              '$progress% completion rate',
              Icons.check_circle_rounded,
              AppPalette.forest
            ),
            (
              'Avg Net',
              _money(average),
              'Market Competitive Rate',
              Icons.groups_rounded,
              AppPalette.ink
            ),
          ];
          return Wrap(spacing: gap, runSpacing: gap, children: [
            for (final card in cards)
              SizedBox(
                  width: width,
                  child: _SalaryMetric(
                      label: card.$1,
                      value: card.$2,
                      caption: card.$3,
                      icon: card.$4,
                      tint: card.$5))
          ]);
        }),
        const SizedBox(height: 12),
        GlassCard(
            padding: const EdgeInsets.all(14),
            child: Column(children: [
              TextField(
                  controller: _search,
                  onChanged: (_) => setState(() => _page = 0),
                  decoration: const InputDecoration(
                      prefixIcon: Icon(Icons.search_rounded),
                      labelText: 'Search employees',
                      isDense: true)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                _filter(
                    'Month',
                    _month == 'All months' ? _month : _monthLabel(_month),
                    ['All months', ..._months.map(_monthLabel)],
                    (value) => setState(() {
                          _month = value == 'All months'
                              ? value
                              : _months
                                  .firstWhere((m) => _monthLabel(m) == value);
                          _page = 0;
                        })),
                _filter(
                    'Status',
                    _status,
                    ['All statuses', 'Draft', 'Pending', 'Approved', 'Paid'],
                    (value) => setState(() {
                          _status = value;
                          _page = 0;
                        })),
                _filter(
                    'Department',
                    _department,
                    ['All departments', ..._departments],
                    (value) => setState(() {
                          _department = value;
                          _page = 0;
                        })),
              ]),
            ])),
        const SizedBox(height: 12),
        Align(
            alignment: Alignment.centerRight,
            child: FilledButton.icon(
                onPressed: () => _edit(),
                icon: const Icon(Icons.add_rounded),
                label: const Text('Add Entry'))),
        const SizedBox(height: 10),
        if (_error != null)
          EmptyStateView(
            title: 'Could not load salaries',
            message: _error!,
            icon: Icons.cloud_off_rounded,
            actionLabel: 'Retry',
            onAction: _load,
          )
        else if (_loading && _rows.isEmpty)
          const LoadingBlock(label: 'Loading salary records...')
        else if (visible.isEmpty)
          const EmptyStateView(
              title: 'No salary entries',
              message: 'Salary records created in the portal will appear here.',
              icon: Icons.search_off_rounded)
        else
          ...visible.map((row) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _SalaryTile(
                  row: row,
                  money: _money,
                  monthLabel: _monthLabel,
                  onTap: () => _details(row)))),
        Row(children: [
          Expanded(
              child: Text(
                  'Showing ${rows.isEmpty ? 0 : _page * 4 + 1} to ${((_page + 1) * 4).clamp(0, rows.length)} of ${rows.length} entries',
                  style: Theme.of(context).textTheme.bodySmall)),
          IconButton(
              onPressed: _page == 0 ? null : () => setState(() => _page--),
              icon: const Icon(Icons.chevron_left_rounded)),
          Text('${_page + 1} / $pages'),
          IconButton(
              onPressed:
                  _page + 1 >= pages ? null : () => setState(() => _page++),
              icon: const Icon(Icons.chevron_right_rounded))
        ]),
      ],
    );
  }

  Widget _filter(String label, String value, List<String> items,
          ValueChanged<String> onChanged) =>
      SizedBox(
          width: 190,
          child: DropdownButtonFormField<String>(
              initialValue: value,
              isExpanded: true,
              decoration: InputDecoration(labelText: label, isDense: true),
              items: items
                  .map((item) => DropdownMenuItem(
                      value: item,
                      child: Text(item, overflow: TextOverflow.ellipsis)))
                  .toList(),
              onChanged: (next) {
                if (next != null) onChanged(next);
              }));
}

class _SalaryMetric extends StatelessWidget {
  const _SalaryMetric(
      {required this.label,
      required this.value,
      required this.caption,
      required this.icon,
      required this.tint});
  final String label, value, caption;
  final IconData icon;
  final Color tint;
  @override
  Widget build(BuildContext context) => GlassCard(
      padding: const EdgeInsets.all(14),
      blurSigma: 10,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, color: tint),
        const SizedBox(height: 12),
        Text(value,
            style: Theme.of(context)
                .textTheme
                .titleLarge
                ?.copyWith(fontWeight: FontWeight.w800)),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 4),
        Text(caption,
            style: Theme.of(context)
                .textTheme
                .bodySmall
                ?.copyWith(fontWeight: FontWeight.w500))
      ]));
}

class _SalaryTile extends StatelessWidget {
  const _SalaryTile(
      {required this.row,
      required this.money,
      required this.monthLabel,
      required this.onTap});
  final _Salary row;
  final String Function(num) money;
  final String Function(String) monthLabel;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final tone = switch (row.status) {
      'Paid' => AppPalette.forest,
      'Pending' => AppPalette.amber,
      'Approved' => AppPalette.cobalt,
      _ => AppPalette.ink
    };
    return GlassCard(
        padding: EdgeInsets.zero,
        blurSigma: 8,
        child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(24),
            child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        CircleAvatar(
                            backgroundColor: AppPalette.shell,
                            foregroundColor: AppPalette.cobalt,
                            child: Text(row.name
                                .trim()
                                .split(RegExp(r'\s+'))
                                .take(2)
                                .map((word) => word.isEmpty ? '' : word[0])
                                .join()
                                .toUpperCase())),
                        const SizedBox(width: 12),
                        Expanded(
                            child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                              Text(row.name,
                                  style:
                                      Theme.of(context).textTheme.titleMedium),
                              Text(row.email,
                                  style: Theme.of(context).textTheme.bodySmall)
                            ])),
                        Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                                color: tone.withValues(alpha: .12),
                                borderRadius: BorderRadius.circular(99)),
                            child: Text(row.status,
                                style: TextStyle(
                                    color: tone,
                                    fontWeight: FontWeight.w800,
                                    fontSize: 12)))
                      ]),
                      const SizedBox(height: 14),
                      Wrap(spacing: 18, runSpacing: 10, children: [
                        Text(row.department),
                        Text(monthLabel(row.month)),
                        Text('Gross ${money(row.gross)}'),
                        Text('Deduct. -${money(row.deductions)}')
                      ]),
                      const Divider(height: 22),
                      Row(children: [
                        const Expanded(child: Text('Net salary')),
                        Text(money(row.gross - row.deductions),
                            style: Theme.of(context)
                                .textTheme
                                .titleMedium
                                ?.copyWith(fontWeight: FontWeight.w800))
                      ]),
                    ]))));
  }
}

class _SalaryDetails extends StatelessWidget {
  const _SalaryDetails(
      {required this.row,
      required this.money,
      required this.monthLabel,
      required this.onEdit});
  final _Salary row;
  final String Function(num) money;
  final String Function(String) monthLabel;
  final VoidCallback onEdit;
  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.all(16),
      child: GlassCard(
          blurSigma: 16,
          child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  Expanded(
                      child: Text('Salary Details',
                          style: Theme.of(context).textTheme.headlineMedium)),
                  IconButton(
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded))
                ]),
                Text('${row.name} · ${monthLabel(row.month)}',
                    style: Theme.of(context).textTheme.bodyMedium),
                const SizedBox(height: 16),
                Text(row.email),
                Text('${row.code} · ${row.position}'),
                const SizedBox(height: 14),
                _detail('Status', row.status),
                _detail('Method', row.method),
                _detail('Payment date',
                    row.payDate.isEmpty ? 'Not paid yet' : row.payDate),
                const Divider(height: 22),
                _detail('Gross', money(row.gross)),
                _detail('Deductions', '-${money(row.deductions)}'),
                _detail('Net salary', money(row.gross - row.deductions)),
                const SizedBox(height: 12),
                Text(row.notes.isEmpty ? 'No notes added.' : row.notes,
                    style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 12),
                Align(
                    alignment: Alignment.centerRight,
                    child: FilledButton.icon(
                        onPressed: onEdit,
                        icon: const Icon(Icons.edit_rounded),
                        label: const Text('Edit Salary'))),
              ])));
  Widget _detail(String label, String value) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(children: [
        Expanded(
            child: Text(label, style: const TextStyle(color: AppPalette.ink))),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w700))
      ]));
}

class _SalaryEditor extends StatefulWidget {
  const _SalaryEditor({this.initial});
  final _Salary? initial;
  @override
  State<_SalaryEditor> createState() => _SalaryEditorState();
}

class _SalaryEditorState extends State<_SalaryEditor> {
  late final _name = TextEditingController(text: widget.initial?.name ?? '');
  late final _email = TextEditingController(text: widget.initial?.email ?? '');
  late final _code = TextEditingController(text: widget.initial?.code ?? '');
  late final _position =
      TextEditingController(text: widget.initial?.position ?? '');
  late final _department =
      TextEditingController(text: widget.initial?.department ?? '');
  late final _month = TextEditingController(
      text: widget.initial?.month ?? _currentPayrollMonth());
  late final _gross =
      TextEditingController(text: '${widget.initial?.gross ?? 0}');
  late final _deductions =
      TextEditingController(text: '${widget.initial?.deductions ?? 0}');
  late final _date = TextEditingController(text: widget.initial?.payDate ?? '');
  late final _notes = TextEditingController(text: widget.initial?.notes ?? '');
  late String _status = widget.initial?.status ?? 'Draft';
  late String _method = widget.initial?.method ?? 'Bank Transfer';
  String? _error;
  double get _net =>
      (double.tryParse(_gross.text) ?? 0) -
      (double.tryParse(_deductions.text) ?? 0);
  @override
  void dispose() {
    for (final c in [
      _name,
      _email,
      _code,
      _position,
      _department,
      _month,
      _gross,
      _deductions,
      _date,
      _notes
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  void _save() {
    if (_name.text.trim().isEmpty ||
        _position.text.trim().isEmpty ||
        _department.text.trim().isEmpty ||
        _month.text.trim().isEmpty) {
      setState(() => _error =
          'Employee name, department, position, and month are required.');
      return;
    }
    if (_net < 0) {
      setState(() => _error = 'Net salary cannot be negative.');
      return;
    }
    final name = _name.text.trim();
    Navigator.pop(context, (
      id: widget.initial?.id ?? 'SAL-${DateTime.now().millisecondsSinceEpoch}',
      name: name,
      email: _email.text.trim().isEmpty
          ? '${name.toLowerCase().replaceAll(RegExp(r'\s+'), '.')}@infinity.com'
          : _email.text.trim(),
      code: _code.text.trim().isEmpty ? 'EMP-NEW' : _code.text.trim(),
      position: _position.text.trim(),
      department: _department.text.trim(),
      month: _month.text.trim(),
      gross: double.tryParse(_gross.text) ?? 0,
      deductions: double.tryParse(_deductions.text) ?? 0,
      status: _status,
      method: _method,
      payDate: _date.text.trim(),
      notes: _notes.text.trim()
    ));
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
          title: Text(widget.initial == null
              ? 'Create Salary Entry'
              : 'Edit Salary Entry'),
          content: SizedBox(
              width: 480,
              child: SingleChildScrollView(
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                if (_error != null)
                  Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(_error!,
                          style: const TextStyle(color: AppPalette.danger))),
                _field(_name, 'Employee Name'),
                _field(_email, 'Email'),
                _field(_code, 'Employee Code'),
                _field(_position, 'Position'),
                _field(_department, 'Department'),
                _field(_month, 'Month (YYYY-MM)'),
                Row(children: [
                  Expanded(child: _field(_gross, 'Gross')),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_deductions, 'Deductions'))
                ]),
                DropdownButtonFormField<String>(
                    initialValue: _status,
                    decoration: const InputDecoration(labelText: 'Status'),
                    items: const ['Draft', 'Pending', 'Approved', 'Paid']
                        .map((v) => DropdownMenuItem(value: v, child: Text(v)))
                        .toList(),
                    onChanged: (v) => setState(() => _status = v ?? _status)),
                DropdownButtonFormField<String>(
                    initialValue: _method,
                    decoration:
                        const InputDecoration(labelText: 'Payment method'),
                    items: const ['Bank Transfer', 'Cash', 'Wallet']
                        .map((v) => DropdownMenuItem(value: v, child: Text(v)))
                        .toList(),
                    onChanged: (v) => setState(() => _method = v ?? _method)),
                _field(_date, 'Payment Date'),
                _field(_notes, 'Notes'),
                const SizedBox(height: 8),
                Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                        'Net salary preview: \$${_net.toStringAsFixed(2)}',
                        style: const TextStyle(fontWeight: FontWeight.w800))),
              ]))),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: _save,
                child: Text(
                    widget.initial == null ? 'Create Entry' : 'Save Changes'))
          ]);
  Widget _field(TextEditingController c, String label) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: TextField(
          controller: c,
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(labelText: label, isDense: true)));
}
