import 'dart:async';

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class FinancialsScreen extends StatefulWidget {
  const FinancialsScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<FinancialsScreen> createState() => _FinancialsScreenState();
}

class _FinancialsScreenState extends State<FinancialsScreen> {
  static const _tabs = [
    ('Budget', Icons.account_balance_wallet_outlined),
    ('Invoices', Icons.receipt_long_outlined),
    ('Cash Flow', Icons.swap_vert_rounded),
    ('Cash Book', Icons.menu_book_rounded),
    ('Petty Cash', Icons.payments_outlined),
  ];

  int _tab = 0;
  bool _loading = true;
  bool _saving = false;
  String? _error;
  List<JsonMap> _rows = const [];
  List<JsonMap> _categories = const [];

  FinanceResource get _resource => switch (_tab) {
        0 => FinanceResource.budgetEntries,
        1 => FinanceResource.invoices,
        2 => FinanceResource.cashFlow,
        3 => FinanceResource.cashBookTransactions,
        _ => FinanceResource.pettyCash,
      };

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant FinancialsScreen oldWidget) {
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
      final result = await Future.wait<List<JsonMap>>([
        widget.repository.fetchFinanceRows(_resource),
        if (_tab == 0)
          widget.repository.fetchFinanceRows(FinanceResource.budgetCategories)
        else if (_tab == 3)
          widget.repository.fetchFinanceRows(
            FinanceResource.cashBookCategories,
          )
        else
          Future.value(const <JsonMap>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _rows = result[0];
        _categories = result[1];
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _create() async {
    final resource = switch (_tab) {
      0 => FinanceResource.budgetEntries,
      2 => FinanceResource.cashFlow,
      3 => FinanceResource.cashBookTransactions,
      4 => FinanceResource.pettyCash,
      _ => null,
    };
    if (resource == null) return;

    final created = await showModalBottomSheet<JsonMap>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _FinanceEntrySheet(
        tab: _tab,
        categories: _categories,
      ),
    );
    if (created == null) return;

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.createFinanceRow(resource, created);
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

  Future<void> _createInvoice() async {
    final created = await showModalBottomSheet<JsonMap>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const _InvoiceCreateSheet(),
    );
    if (created == null) return;

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final companyId = await widget.repository.resolveCompanyId();
      await widget.repository.createFinanceRow(
        FinanceResource.invoices,
        {...created, if (companyId != null) 'companyId': companyId},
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

  Future<void> _markInvoicePaid(JsonMap invoice) async {
    final id = readString(invoice['id']);
    if (id.isEmpty) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.updateFinanceRow(
        FinanceResource.invoices,
        id,
        {
          'status': 'PAID',
          'paidAt': DateTime.now().toUtc().toIso8601String(),
        },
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

  Future<void> _deleteInvoice(JsonMap invoice) async {
    final number = readString(invoice['number'], fallback: 'this invoice');
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete invoice?'),
        content: Text('Delete $number? This cannot be undone.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    final id = readString(invoice['id']);
    if (id.isEmpty) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.repository.deleteFinanceRow(FinanceResource.invoices, id);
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

  double _sum(
    String field, {
    bool Function(JsonMap row)? where,
  }) =>
      _rows
          .where((row) => where == null || where(row))
          .fold<double>(0, (sum, row) => sum + readDouble(row[field]));

  List<Widget> _metricCards() {
    final inflowType = _tab == 2 ? 'INFLOW' : 'INCOME';
    final outflowType = _tab == 2 ? 'OUTFLOW' : 'EXPENSE';
    final incoming = _sum(
      'amount',
      where: (row) => readString(row['type']).toUpperCase() == inflowType,
    );
    final outgoing = _sum(
      'amount',
      where: (row) => readString(row['type']).toUpperCase() == outflowType,
    );

    if (_tab == 0) {
      final planned = _sum('plannedAmount');
      final actual = _sum('actualAmount');
      return [
        MetricCard(
          label: 'Planned',
          value: 'JOD ${planned.toStringAsFixed(0)}',
          icon: Icons.account_balance_wallet_rounded,
          tint: AppPalette.cobalt,
        ),
        MetricCard(
          label: 'Actual',
          value: 'JOD ${actual.toStringAsFixed(0)}',
          icon: Icons.payments_rounded,
          tint: AppPalette.electric,
        ),
        MetricCard(
          label: 'Remaining',
          value: 'JOD ${(planned - actual).toStringAsFixed(0)}',
          icon: Icons.savings_rounded,
          tint: actual <= planned ? AppPalette.success : AppPalette.warning,
        ),
      ];
    }
    if (_tab == 1) {
      final billed = _sum('amount');
      final paid = _sum(
        'amount',
        where: (row) => readString(row['status']).toUpperCase() == 'PAID',
      );
      return [
        MetricCard(
          label: 'Billed',
          value: 'JOD ${billed.toStringAsFixed(0)}',
          icon: Icons.receipt_long_rounded,
          tint: AppPalette.cobalt,
        ),
        MetricCard(
          label: 'Paid',
          value: 'JOD ${paid.toStringAsFixed(0)}',
          icon: Icons.verified_rounded,
          tint: AppPalette.success,
        ),
        MetricCard(
          label: 'Outstanding',
          value: 'JOD ${(billed - paid).toStringAsFixed(0)}',
          icon: Icons.pending_actions_rounded,
          tint: AppPalette.warning,
        ),
      ];
    }
    if (_tab == 2 || _tab == 3) {
      return [
        MetricCard(
          label: 'Inflow',
          value: 'JOD ${incoming.toStringAsFixed(0)}',
          icon: Icons.south_west_rounded,
          tint: AppPalette.success,
        ),
        MetricCard(
          label: 'Outflow',
          value: 'JOD ${outgoing.toStringAsFixed(0)}',
          icon: Icons.north_east_rounded,
          tint: AppPalette.warning,
        ),
        MetricCard(
          label: _tab == 2 ? 'Net flow' : 'Net cash book',
          value: 'JOD ${(incoming - outgoing).toStringAsFixed(0)}',
          icon: Icons.swap_vert_rounded,
          tint: incoming >= outgoing ? AppPalette.success : AppPalette.warning,
        ),
      ];
    }

    final balance =
        _rows.isEmpty ? 0.0 : readDouble(_rows.first['balanceAfter']);
    final issued = _sum(
      'amount',
      where: (row) => readString(row['type']).toUpperCase() == 'ISSUE',
    );
    final replenished = _sum(
      'amount',
      where: (row) => readString(row['type']).toUpperCase() == 'REPLENISH',
    );
    return [
      MetricCard(
        label: 'Current balance',
        value: 'JOD ${balance.toStringAsFixed(0)}',
        icon: Icons.account_balance_rounded,
        tint: AppPalette.cobalt,
      ),
      MetricCard(
        label: 'Issued',
        value: 'JOD ${issued.toStringAsFixed(0)}',
        icon: Icons.outbound_rounded,
        tint: AppPalette.warning,
      ),
      MetricCard(
        label: 'Replenished',
        value: 'JOD ${replenished.toStringAsFixed(0)}',
        icon: Icons.move_to_inbox_rounded,
        tint: AppPalette.success,
      ),
    ];
  }

  String _title(JsonMap row) {
    final category = asJsonMap(row['category']);
    return readString(
      row['number'],
      fallback: readString(
        row['item'],
        fallback: readString(
          row['categoryName'],
          fallback: readString(
            category['name'],
            fallback: readString(
              row['description'],
              fallback:
                  readString(row['clientName'], fallback: 'Finance entry'),
            ),
          ),
        ),
      ),
    );
  }

  String _date(JsonMap row) {
    final raw = readString(
      row['date'],
      fallback: readString(row['periodStart'], fallback: row['issuedAt']),
    );
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return raw;
    return MaterialLocalizations.of(context).formatMediumDate(parsed.toLocal());
  }

  Color _statusColor(String value) {
    final status = value.toUpperCase();
    if ({'PAID', 'INFLOW', 'INCOME', 'REPLENISH'}.contains(status)) {
      return AppPalette.success;
    }
    if ({'OVERDUE', 'OUTFLOW', 'EXPENSE', 'ISSUE'}.contains(status)) {
      return AppPalette.warning;
    }
    return AppPalette.cobalt;
  }

  @override
  Widget build(BuildContext context) {
    final tabTitle = _tabs[_tab].$1;
    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
        children: [
          SectionHeader(
            title: 'Financials',
            subtitle:
                'Budgets, invoices, cash flow, and cash management from the portal.',
            icon: Icons.account_balance_rounded,
            tint: AppPalette.cobalt,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 16),
          SizedBox(
            height: 48,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _tabs.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (context, index) {
                final selected = index == _tab;
                return ChoiceChip(
                  label: Text(_tabs[index].$1),
                  avatar: Icon(_tabs[index].$2, size: 18),
                  selected: selected,
                  onSelected: (_) {
                    setState(() => _tab = index);
                    unawaited(_load());
                  },
                );
              },
            ),
          ),
          const SizedBox(height: 14),
          if (_error != null)
            EmptyStateView(
              title: 'Could not load $tabTitle',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading financial records...')
          else ...[
            LayoutBuilder(
              builder: (context, constraints) {
                final columns = constraints.maxWidth >= 1100 ? 3 : 2;
                return GridView.count(
                  crossAxisCount: columns,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                  childAspectRatio: columns == 3 ? 1.55 : 1.85,
                  children: _metricCards(),
                );
              },
            ),
            const SizedBox(height: 16),
            if (_error != null)
              Text(_error!, style: const TextStyle(color: AppPalette.danger)),
            if (_rows.isEmpty)
              EmptyStateView(
                title: 'No $tabTitle records yet',
                message: 'New entries created here will use the portal API.',
                icon: Icons.receipt_long_outlined,
              )
            else
              for (final row in _rows)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: GlassCard(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            color: AppPalette.cobalt.withValues(alpha: 0.10),
                            borderRadius: BorderRadius.circular(15),
                          ),
                          child: Icon(_tabs[_tab].$2, color: AppPalette.cobalt),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _title(row),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 4),
                              Text(
                                [
                                  _date(row),
                                  readString(row['type']),
                                  readString(row['status']),
                                ].where((part) => part.isNotEmpty).join(' · '),
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              'JOD ${readDouble(row['amount'] ?? row['plannedAmount']).toStringAsFixed(0)}',
                              style: Theme.of(context)
                                  .textTheme
                                  .titleSmall
                                  ?.copyWith(fontWeight: FontWeight.w800),
                            ),
                            if (readString(row['type']).isNotEmpty)
                              StatusBadge(
                                label: readString(row['type']),
                                color: _statusColor(readString(row['type'])),
                              ),
                          ],
                        ),
                        if (_tab == 1)
                          PopupMenuButton<String>(
                            enabled: !_saving,
                            tooltip: 'Invoice actions',
                            onSelected: (action) {
                              if (action == 'paid') {
                                unawaited(_markInvoicePaid(row));
                              } else if (action == 'delete') {
                                unawaited(_deleteInvoice(row));
                              }
                            },
                            itemBuilder: (context) => [
                              if (readString(row['status']).toUpperCase() !=
                                  'PAID')
                                const PopupMenuItem(
                                  value: 'paid',
                                  child: Text('Mark as paid'),
                                ),
                              const PopupMenuItem(
                                value: 'delete',
                                child: Text('Delete invoice'),
                              ),
                            ],
                          ),
                      ],
                    ),
                  ),
                ),
            if (_saving) const LinearProgressIndicator(),
            if (_tab != 1)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: FilledButton.icon(
                  onPressed: _saving ? null : _create,
                  icon: const Icon(Icons.add_rounded),
                  label: Text(_tab == 0 ? 'Add budget entry' : 'Add entry'),
                ),
              ),
            if (_tab == 1)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: FilledButton.icon(
                  onPressed: _saving ? null : _createInvoice,
                  icon: const Icon(Icons.add_rounded),
                  label: const Text('Create invoice'),
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _FinanceEntrySheet extends StatefulWidget {
  const _FinanceEntrySheet({required this.tab, required this.categories});

  final int tab;
  final List<JsonMap> categories;

  @override
  State<_FinanceEntrySheet> createState() => _FinanceEntrySheetState();
}

class _FinanceEntrySheetState extends State<_FinanceEntrySheet> {
  final _formKey = GlobalKey<FormState>();
  final _controllers = <String, TextEditingController>{};
  String _type = '';
  String? _categoryId;

  TextEditingController _controller(String key, {String initial = ''}) =>
      _controllers.putIfAbsent(key, () => TextEditingController(text: initial));

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isBudget = widget.tab == 0;
    final isCashFlow = widget.tab == 2;
    final isCashBook = widget.tab == 3;
    final isPetty = widget.tab == 4;
    final title = isBudget
        ? 'Add budget entry'
        : isCashFlow
            ? 'Add cash flow entry'
            : isCashBook
                ? 'Add cash book transaction'
                : 'Add petty cash transaction';
    final types = isCashFlow
        ? const ['INFLOW', 'OUTFLOW']
        : isCashBook
            ? const ['INCOME', 'EXPENSE']
            : isPetty
                ? const ['ISSUE', 'REPLENISH']
                : const <String>[];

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
                Text(title, style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 18),
                if (types.isNotEmpty)
                  DropdownButtonFormField<String>(
                    initialValue: _type.isEmpty ? types.first : _type,
                    decoration: const InputDecoration(labelText: 'Type'),
                    items: [
                      for (final type in types)
                        DropdownMenuItem(value: type, child: Text(type)),
                    ],
                    onChanged: (value) =>
                        setState(() => _type = value ?? types.first),
                  ),
                if (isBudget || isCashBook)
                  DropdownButtonFormField<String>(
                    initialValue: _categoryId,
                    decoration: InputDecoration(
                      labelText:
                          isBudget ? 'Budget category' : 'Cash book category',
                    ),
                    items: [
                      for (final category in widget.categories.where((row) =>
                          !isCashBook ||
                          readString(row['type']) ==
                              (_type.isEmpty ? 'INCOME' : _type)))
                        DropdownMenuItem(
                          value: readString(category['id']),
                          child: Text(readString(category['name'])),
                        ),
                    ],
                    onChanged: (value) => setState(() => _categoryId = value),
                    validator: (value) =>
                        value == null ? 'Choose a category' : null,
                  ),
                if (isBudget) ...[
                  _FinanceInput(
                      controller: _controller('periodStart', initial: _today()),
                      label: 'Period start (YYYY-MM-DD)'),
                  _FinanceInput(
                      controller: _controller('periodEnd', initial: _today()),
                      label: 'Period end (YYYY-MM-DD)'),
                  _FinanceInput(
                      controller: _controller('plannedAmount'),
                      label: 'Planned amount (JOD)',
                      numeric: true),
                  _FinanceInput(
                      controller: _controller('actualAmount', initial: '0'),
                      label: 'Actual amount (JOD)',
                      numeric: true),
                  _FinanceInput(
                      controller: _controller('notes'),
                      label: 'Notes',
                      required: false),
                ] else if (isCashFlow) ...[
                  _FinanceInput(
                      controller: _controller('date', initial: _today()),
                      label: 'Date (YYYY-MM-DD)'),
                  _FinanceInput(
                      controller: _controller('category'),
                      label: 'Category',
                      required: false),
                  _FinanceInput(
                      controller: _controller('amount'),
                      label: 'Amount (JOD)',
                      numeric: true),
                  _FinanceInput(
                      controller: _controller('description'),
                      label: 'Description',
                      required: false),
                ] else if (isPetty) ...[
                  _FinanceInput(
                      controller: _controller('date', initial: _today()),
                      label: 'Date (YYYY-MM-DD)'),
                  _FinanceInput(controller: _controller('item'), label: 'Item'),
                  _FinanceInput(
                      controller: _controller('staff'),
                      label: 'Staff',
                      required: false),
                  _FinanceInput(
                      controller: _controller('amount'),
                      label: 'Amount (JOD)',
                      numeric: true),
                  _FinanceInput(
                      controller: _controller('reference'),
                      label: 'Reference',
                      required: false),
                  _FinanceInput(
                      controller: _controller('description'),
                      label: 'Description',
                      required: false),
                ] else ...[
                  _FinanceInput(
                      controller: _controller('date', initial: _today()),
                      label: 'Date (YYYY-MM-DD)'),
                  _FinanceInput(
                      controller: _controller('amount'),
                      label: 'Amount (JOD)',
                      numeric: true),
                  _FinanceInput(
                      controller: _controller('note'),
                      label: 'Note',
                      required: false),
                ],
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () {
                      if (!(_formKey.currentState?.validate() ?? false)) return;
                      final result = <String, dynamic>{
                        if (_type.isNotEmpty) 'type': _type,
                        if (_categoryId != null) 'categoryId': _categoryId,
                        if (isBudget) ...{
                          'periodStart': _controllers['periodStart']!.text,
                          'periodEnd': _controllers['periodEnd']!.text,
                          'plannedAmount':
                              int.tryParse(_controllers['plannedAmount']!.text),
                          'actualAmount':
                              int.tryParse(_controllers['actualAmount']!.text),
                          'notes': _controllers['notes']!.text,
                        } else ...{
                          'date': _controllers['date']!.text,
                          'amount': int.tryParse(_controllers['amount']!.text),
                          if (isCashFlow) ...{
                            'category': _controllers['category']!.text,
                            'description': _controllers['description']!.text,
                          },
                          if (isPetty) ...{
                            'item': _controllers['item']!.text,
                            'staff': _controllers['staff']!.text,
                            'reference': _controllers['reference']!.text,
                            'description': _controllers['description']!.text,
                          },
                          if (isCashBook) ...{
                            'categoryName':
                                readString(widget.categories.firstWhere(
                              (row) => readString(row['id']) == _categoryId,
                              orElse: () => const <String, dynamic>{},
                            )['name']),
                            'note': _controllers['note']!.text,
                          },
                        },
                      };
                      Navigator.of(context).pop(result);
                    },
                    child: const Text('Save entry'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  String _today() {
    final now = DateTime.now();
    return '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
  }
}

class _FinanceInput extends StatelessWidget {
  const _FinanceInput({
    required this.controller,
    required this.label,
    this.numeric = false,
    this.required = true,
  });

  final TextEditingController controller;
  final String label;
  final bool numeric;
  final bool required;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: TextFormField(
        controller: controller,
        keyboardType: numeric ? TextInputType.number : TextInputType.text,
        decoration: InputDecoration(labelText: label),
        validator: (value) =>
            required && (value == null || value.trim().isEmpty)
                ? 'This field is required'
                : null,
      ),
    );
  }
}

class _InvoiceCreateSheet extends StatefulWidget {
  const _InvoiceCreateSheet();

  @override
  State<_InvoiceCreateSheet> createState() => _InvoiceCreateSheetState();
}

class _InvoiceCreateSheetState extends State<_InvoiceCreateSheet> {
  final _formKey = GlobalKey<FormState>();
  final _clientName = TextEditingController();
  final _clientEmail = TextEditingController();
  final _clientAddress = TextEditingController();
  final _title = TextEditingController();
  final _studentName = TextEditingController();
  final _studentAge = TextEditingController();
  final _guardianName = TextEditingController();
  final _emergencyPhone = TextEditingController();
  final _membershipId = TextEditingController();
  final _programName = TextEditingController();
  final _coachName = TextEditingController();
  final _branch = TextEditingController();
  final _sessionsPerWeek = TextEditingController();
  final _totalSessions = TextEditingController();
  final _tax = TextEditingController();
  final _discount = TextEditingController();
  final _amountPaid = TextEditingController();
  final _bankName = TextEditingController();
  final _accountName = TextEditingController();
  final _iban = TextEditingController();
  final _swift = TextEditingController();
  final _note = TextEditingController();
  final List<_InvoiceLineDraft> _lineItems = [_InvoiceLineDraft()];
  final List<_InvoiceInstallmentDraft> _installments = [];
  late String _issuedAt;
  late String _dueDate;
  late String _trainingStart;
  late String _trainingEnd;
  String _invoiceSource = 'member';
  String _currency = 'JOD';
  String _status = 'SENT';
  String _paymentMethod = 'CARD';
  bool _cashAccepted = true;
  bool _useInstallments = false;

  @override
  void initState() {
    super.initState();
    final today = DateTime.now();
    _issuedAt = _dateValue(today);
    _dueDate = _dateValue(today.add(const Duration(days: 14)));
    _trainingStart = _dateValue(today);
    _trainingEnd = _dateValue(today.add(const Duration(days: 90)));
  }

  @override
  void dispose() {
    _clientName.dispose();
    _clientEmail.dispose();
    _clientAddress.dispose();
    _title.dispose();
    _studentName.dispose();
    _studentAge.dispose();
    _guardianName.dispose();
    _emergencyPhone.dispose();
    _membershipId.dispose();
    _programName.dispose();
    _coachName.dispose();
    _branch.dispose();
    _sessionsPerWeek.dispose();
    _totalSessions.dispose();
    _tax.dispose();
    _discount.dispose();
    _amountPaid.dispose();
    _bankName.dispose();
    _accountName.dispose();
    _iban.dispose();
    _swift.dispose();
    _note.dispose();
    for (final item in _lineItems) {
      item.dispose();
    }
    for (final item in _installments) {
      item.dispose();
    }
    super.dispose();
  }

  String _dateValue(DateTime date) =>
      '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';

  Future<void> _chooseDate({required bool due}) async {
    final current =
        DateTime.tryParse(due ? _dueDate : _issuedAt) ?? DateTime.now();
    final initial = due && DateTime.tryParse(_issuedAt) != null
        ? DateTime.tryParse(_issuedAt)!
        : current;
    final selected = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (selected == null || !mounted) return;
    setState(() {
      if (due) {
        _dueDate = _dateValue(selected);
      } else {
        _issuedAt = _dateValue(selected);
        if (DateTime.parse(_dueDate).isBefore(selected)) {
          _dueDate = _dateValue(selected);
        }
      }
    });
  }

  Future<void> _chooseTrainingDate({required bool end}) async {
    final current = DateTime.tryParse(end ? _trainingEnd : _trainingStart) ??
        DateTime.now();
    final selected = await showDatePicker(
      context: context,
      initialDate: current,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (selected == null || !mounted) return;
    setState(() {
      if (end) {
        _trainingEnd = _dateValue(selected);
      } else {
        _trainingStart = _dateValue(selected);
      }
    });
  }

  Future<void> _chooseInstallmentDate(
      _InvoiceInstallmentDraft installment) async {
    final current = DateTime.tryParse(installment.dueDate) ?? DateTime.now();
    final selected = await showDatePicker(
      context: context,
      initialDate: current,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (selected == null || !mounted) return;
    setState(() => installment.dueDate = _dateValue(selected));
  }

  void _save() {
    if (!_formKey.currentState!.validate()) return;
    final payloadItems = <JsonMap>[];
    for (final item in _lineItems) {
      final quantity = double.tryParse(item.quantity.text.trim());
      final unitPrice = double.tryParse(item.unitPrice.text.trim());
      if (item.description.text.trim().isEmpty ||
          quantity == null ||
          quantity <= 0 ||
          unitPrice == null ||
          unitPrice < 0) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text(
                  'Check every line item description, quantity, and price.')),
        );
        return;
      }
      payloadItems.add({
        'description': item.description.text.trim(),
        'quantity': quantity,
        'unitPrice': unitPrice.round(),
        'lineTotal': (quantity * unitPrice).round(),
      });
    }
    final subtotal = payloadItems.fold<int>(
      0,
      (sum, item) => sum + readInt(item['lineTotal']),
    );
    final taxInput = _tax.text.trim();
    final discountInput = _discount.text.trim();
    final tax = taxInput.isEmpty ? 0.0 : double.tryParse(taxInput);
    final discount =
        discountInput.isEmpty ? 0.0 : double.tryParse(discountInput);
    if (tax == null || discount == null || tax < 0 || discount < 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text(
                'Tax and discount must be valid amounts of zero or greater.')),
      );
      return;
    }
    final taxAmount = tax.round();
    final discountAmount = discount.round();
    final amount = subtotal + taxAmount - discountAmount;
    if (amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('The invoice total must be greater than zero.')),
      );
      return;
    }
    if (_invoiceSource == 'member' &&
        DateTime.parse(_trainingEnd).isBefore(DateTime.parse(_trainingStart))) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content:
                Text('Training end date must be on or after its start date.')),
      );
      return;
    }
    final studentAgeText = _studentAge.text.trim();
    final studentAge =
        studentAgeText.isEmpty ? null : int.tryParse(studentAgeText);
    final emergencyPhone = _emergencyPhone.text.trim();
    final sessionsPerWeekText = _sessionsPerWeek.text.trim();
    final sessionsPerWeek = sessionsPerWeekText.isEmpty
        ? null
        : double.tryParse(sessionsPerWeekText);
    final totalSessionsText = _totalSessions.text.trim();
    final totalSessions =
        totalSessionsText.isEmpty ? null : int.tryParse(totalSessionsText);
    if ((studentAgeText.isNotEmpty &&
            (studentAge == null || studentAge <= 0)) ||
        (_invoiceSource == 'member' && emergencyPhone.length < 8) ||
        (sessionsPerWeekText.isNotEmpty &&
            (sessionsPerWeek == null || sessionsPerWeek <= 0)) ||
        (totalSessionsText.isNotEmpty &&
            (totalSessions == null || totalSessions <= 0)) ||
        _note.text.length > 1000) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text(
                'Check student, schedule, emergency contact, and note details.')),
      );
      return;
    }
    if (DateTime.parse(_dueDate).isBefore(DateTime.parse(_issuedAt))) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Due date must be on or after issue date.')),
      );
      return;
    }
    final email = _clientEmail.text.trim();
    if (email.isNotEmpty &&
        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid client email.')),
      );
      return;
    }

    final amountPaidText = _amountPaid.text.trim();
    final parsedAmountPaid =
        amountPaidText.isEmpty ? 0.0 : double.tryParse(amountPaidText);
    if (parsedAmountPaid == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid amount paid.')),
      );
      return;
    }
    var amountPaid = parsedAmountPaid;
    if (_useInstallments) {
      if (_installments.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text('Add an installment or turn the plan off.')),
        );
        return;
      }
      amountPaid = _installments.where((item) => item.isPaid).fold<double>(
          0, (sum, item) => sum + (double.tryParse(item.amount.text) ?? 0));
      for (final item in _installments) {
        final installmentAmount = double.tryParse(item.amount.text.trim());
        if (installmentAmount == null ||
            installmentAmount < 0 ||
            item.dueDate.isEmpty) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content: Text('Check every installment date and amount.')),
          );
          return;
        }
      }
    }
    if (amountPaid < 0 || amountPaid > amount) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text(
                'Amount paid must be between zero and the invoice total.')),
      );
      return;
    }
    final issuedAt = DateTime.parse(_issuedAt).toUtc().toIso8601String();
    final dueDate = DateTime.parse(_dueDate).toUtc().toIso8601String();
    final status = amountPaid >= amount
        ? 'PAID'
        : amountPaid > 0
            ? 'PARTIALLY_PAID'
            : _status;
    Navigator.of(context).pop(<String, dynamic>{
      'title': _title.text.trim(),
      'descriptionText': _title.text.trim(),
      'clientName': _clientName.text.trim(),
      'clientEmail': email,
      'clientAddress': _clientAddress.text.trim(),
      'studentFullName': _studentName.text.trim(),
      'studentAge': studentAge,
      'guardianName': _guardianName.text.trim(),
      'emergencyPhone': emergencyPhone,
      'membershipId': _membershipId.text.trim(),
      'programName': _programName.text.trim(),
      'coachName': _coachName.text.trim(),
      'branch': _branch.text.trim(),
      'trainingPeriodStart':
          DateTime.parse(_trainingStart).toUtc().toIso8601String(),
      'trainingPeriodEnd':
          DateTime.parse(_trainingEnd).toUtc().toIso8601String(),
      'sessionsPerWeek': sessionsPerWeek,
      'totalSessions': totalSessions,
      'bankName': _bankName.text.trim(),
      'accountName': _accountName.text.trim(),
      'iban': _iban.text.trim(),
      'swift': _swift.text.trim(),
      'cashAccepted': _cashAccepted,
      'installments': _useInstallments
          ? _installments
              .map((item) => {
                    'dueDate':
                        DateTime.parse(item.dueDate).toUtc().toIso8601String(),
                    'amount':
                        (double.tryParse(item.amount.text.trim()) ?? 0).round(),
                    'method': item.method,
                    'isPaid': item.isPaid,
                  })
              .toList(growable: false)
          : const [],
      'lineItems': payloadItems,
      'amount': amount,
      'amountPaid': amountPaid.round(),
      'subtotal': subtotal,
      'tax': taxAmount,
      'discount': discountAmount,
      'currency': _currency,
      'status': status,
      'paymentMethod': _paymentMethod,
      'invoiceSource': _invoiceSource,
      'issuedAt': issuedAt,
      'dueDate': dueDate,
      'companyName': 'Infinity Sporty',
      'companyAddress': 'Shemisani, Princess Alia College',
      'companyEmail': 'infinitysportsacademyjo@gmail.com',
      'companyPhone': '07 9624 4059',
      'note': _note.text.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    final subtotalPreview = _lineItems.fold<double>(0, (sum, item) {
      final quantity = double.tryParse(item.quantity.text) ?? 0;
      final unitPrice = double.tryParse(item.unitPrice.text) ?? 0;
      return sum + (quantity * unitPrice).round();
    });
    final taxPreview = double.tryParse(_tax.text) ?? 0;
    final discountPreview = double.tryParse(_discount.text) ?? 0;
    final paidPreview = _useInstallments
        ? _installments.where((item) => item.isPaid).fold<double>(
            0, (sum, item) => sum + (double.tryParse(item.amount.text) ?? 0))
        : double.tryParse(_amountPaid.text) ?? 0;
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
                Text('Create invoice',
                    style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _invoiceSource,
                  decoration: const InputDecoration(labelText: 'Invoice type'),
                  items: const [
                    DropdownMenuItem(
                        value: 'member', child: Text('Member invoice')),
                    DropdownMenuItem(
                        value: 'company', child: Text('Company invoice')),
                  ],
                  onChanged: (value) =>
                      setState(() => _invoiceSource = value ?? 'member'),
                ),
                _FinanceInput(
                    controller: _clientName,
                    label: _invoiceSource == 'company'
                        ? 'Company name'
                        : 'Parent / client name'),
                _FinanceInput(
                    controller: _clientEmail,
                    label: 'Client email',
                    required: false),
                _FinanceInput(
                    controller: _clientAddress,
                    label: 'Client address',
                    required: false),
                _FinanceInput(controller: _title, label: 'Invoice title'),
                if (_invoiceSource == 'member') ...[
                  _FinanceInput(
                      controller: _studentName, label: 'Student full name'),
                  _FinanceInput(
                      controller: _studentAge,
                      label: 'Age (optional)',
                      numeric: true,
                      required: false),
                  _FinanceInput(
                      controller: _guardianName,
                      label: 'Parent / guardian name'),
                  _FinanceInput(
                      controller: _emergencyPhone, label: 'Emergency phone'),
                  _FinanceInput(
                      controller: _membershipId,
                      label: 'Membership ID (optional)',
                      required: false),
                  _FinanceInput(
                      controller: _programName, label: 'Program name'),
                  _FinanceInput(controller: _coachName, label: 'Coach name'),
                  _FinanceInput(
                      controller: _branch, label: 'Location / branch'),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _chooseTrainingDate(end: false),
                          icon: const Icon(Icons.play_arrow_rounded),
                          label: Text('Training: $_trainingStart'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _chooseTrainingDate(end: true),
                          icon: const Icon(Icons.flag_rounded),
                          label: Text('Ends: $_trainingEnd'),
                        ),
                      ),
                    ],
                  ),
                  _FinanceInput(
                      controller: _sessionsPerWeek,
                      label: 'Sessions per week (optional)',
                      numeric: true,
                      required: false),
                  _FinanceInput(
                      controller: _totalSessions,
                      label: 'Total sessions (optional)',
                      numeric: true,
                      required: false),
                ],
                const SizedBox(height: 12),
                Text('Line items',
                    style: Theme.of(context).textTheme.titleMedium),
                for (var index = 0; index < _lineItems.length; index++) ...[
                  const SizedBox(height: 8),
                  GlassCard(
                    padding: const EdgeInsets.all(12),
                    blurSigma: 8,
                    child: Column(
                      children: [
                        TextFormField(
                          controller: _lineItems[index].description,
                          decoration: InputDecoration(
                            labelText: 'Fee ${index + 1} description',
                            suffixIcon: _lineItems.length > 1
                                ? IconButton(
                                    tooltip: 'Remove fee',
                                    onPressed: () => setState(() {
                                      _lineItems.removeAt(index).dispose();
                                    }),
                                    icon: const Icon(Icons.close_rounded),
                                  )
                                : null,
                          ),
                        ),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _lineItems[index].quantity,
                                keyboardType:
                                    const TextInputType.numberWithOptions(
                                        decimal: true),
                                decoration: const InputDecoration(
                                    labelText: 'Quantity'),
                                onChanged: (_) => setState(() {}),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: TextField(
                                controller: _lineItems[index].unitPrice,
                                keyboardType:
                                    const TextInputType.numberWithOptions(
                                        decimal: true),
                                decoration: const InputDecoration(
                                    labelText: 'Unit price'),
                                onChanged: (_) => setState(() {}),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () =>
                        setState(() => _lineItems.add(_InvoiceLineDraft())),
                    icon: const Icon(Icons.add_rounded),
                    label: const Text('Add line item'),
                  ),
                ),
                Row(
                  children: [
                    Expanded(
                      child: _FinanceInput(
                        controller: _tax,
                        label: 'Tax (optional)',
                        numeric: true,
                        required: false,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _FinanceInput(
                        controller: _discount,
                        label: 'Discount (optional)',
                        numeric: true,
                        required: false,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  'Subtotal $_currency ${subtotalPreview.toStringAsFixed(0)}  ·  Total $_currency ${(subtotalPreview + taxPreview.round() - discountPreview.round()).toStringAsFixed(0)}',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _currency,
                  decoration: const InputDecoration(labelText: 'Currency'),
                  items: const [
                    DropdownMenuItem(value: 'JOD', child: Text('JOD')),
                    DropdownMenuItem(value: 'USD', child: Text('USD')),
                    DropdownMenuItem(value: 'EUR', child: Text('EUR')),
                  ],
                  onChanged: (value) =>
                      setState(() => _currency = value ?? 'JOD'),
                ),
                if (_invoiceSource == 'member') ...[
                  _FinanceInput(
                    controller: _amountPaid,
                    label: 'Amount paid',
                    numeric: true,
                    required: false,
                  ),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Use installments'),
                    value: _useInstallments,
                    onChanged: (value) => setState(() {
                      _useInstallments = value;
                      if (value && _installments.isEmpty) {
                        _installments.add(_InvoiceInstallmentDraft(_dueDate));
                      }
                    }),
                  ),
                  if (_useInstallments) ...[
                    for (var index = 0; index < _installments.length; index++)
                      GlassCard(
                        padding: const EdgeInsets.all(10),
                        blurSigma: 8,
                        child: Column(
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: OutlinedButton.icon(
                                    onPressed: () => _chooseInstallmentDate(
                                        _installments[index]),
                                    icon: const Icon(Icons.event_outlined),
                                    label: Text(_installments[index].dueDate),
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Remove installment',
                                  onPressed: () => setState(() {
                                    _installments.removeAt(index).dispose();
                                  }),
                                  icon:
                                      const Icon(Icons.delete_outline_rounded),
                                ),
                              ],
                            ),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _installments[index].amount,
                                    keyboardType:
                                        const TextInputType.numberWithOptions(
                                            decimal: true),
                                    decoration: const InputDecoration(
                                        labelText: 'Amount'),
                                    onChanged: (_) => setState(() {}),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: DropdownButtonFormField<String>(
                                    initialValue: _installments[index].method,
                                    decoration: const InputDecoration(
                                        labelText: 'Method'),
                                    items: const [
                                      DropdownMenuItem(
                                          value: 'BANK', child: Text('Bank')),
                                      DropdownMenuItem(
                                          value: 'CARD', child: Text('Card')),
                                      DropdownMenuItem(
                                          value: 'CASH', child: Text('Cash')),
                                    ],
                                    onChanged: (value) => setState(() =>
                                        _installments[index].method =
                                            value ?? 'CASH'),
                                  ),
                                ),
                              ],
                            ),
                            CheckboxListTile.adaptive(
                              contentPadding: EdgeInsets.zero,
                              title: const Text('Paid'),
                              value: _installments[index].isPaid,
                              onChanged: (value) => setState(() =>
                                  _installments[index].isPaid = value ?? false),
                            ),
                          ],
                        ),
                      ),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () => setState(() => _installments
                            .add(_InvoiceInstallmentDraft(_dueDate))),
                        icon: const Icon(Icons.add_rounded),
                        label: const Text('Add installment'),
                      ),
                    ),
                  ],
                  Text(
                      'Amount paid: $_currency ${paidPreview.round()}  ·  Remaining: $_currency ${(subtotalPreview + taxPreview.round() - discountPreview.round() - paidPreview).round()}',
                      style: Theme.of(context).textTheme.bodyMedium),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Accept cash payments'),
                    value: _cashAccepted,
                    onChanged: (value) => setState(() => _cashAccepted = value),
                  ),
                  _FinanceInput(
                      controller: _bankName,
                      label: 'Bank name (optional)',
                      required: false),
                  _FinanceInput(
                      controller: _accountName,
                      label: 'Account name (optional)',
                      required: false),
                  _FinanceInput(
                      controller: _iban,
                      label: 'IBAN (optional)',
                      required: false),
                  _FinanceInput(
                      controller: _swift,
                      label: 'SWIFT (optional)',
                      required: false),
                ],
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _status,
                  decoration: const InputDecoration(labelText: 'Status'),
                  items: const [
                    DropdownMenuItem(value: 'DRAFT', child: Text('Draft')),
                    DropdownMenuItem(value: 'SENT', child: Text('Pending')),
                    DropdownMenuItem(value: 'OVERDUE', child: Text('Overdue')),
                  ],
                  onChanged: (value) =>
                      setState(() => _status = value ?? 'SENT'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _paymentMethod,
                  decoration:
                      const InputDecoration(labelText: 'Payment method'),
                  items: const [
                    DropdownMenuItem(value: 'CARD', child: Text('Card')),
                    DropdownMenuItem(value: 'CASH', child: Text('Cash')),
                  ],
                  onChanged: (value) =>
                      setState(() => _paymentMethod = value ?? 'CARD'),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 10,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => _chooseDate(due: false),
                      icon: const Icon(Icons.event_outlined),
                      label: Text('Issued: $_issuedAt'),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => _chooseDate(due: true),
                      icon: const Icon(Icons.event_available_outlined),
                      label: Text('Due: $_dueDate'),
                    ),
                  ],
                ),
                _FinanceInput(
                    controller: _note, label: 'Note', required: false),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: _save,
                    icon: const Icon(Icons.receipt_long_rounded),
                    label: const Text('Save invoice'),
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

class _InvoiceLineDraft {
  _InvoiceLineDraft({String description = ''})
      : description = TextEditingController(text: description),
        quantity = TextEditingController(text: '1'),
        unitPrice = TextEditingController(text: '0');

  final TextEditingController description;
  final TextEditingController quantity;
  final TextEditingController unitPrice;

  void dispose() {
    description.dispose();
    quantity.dispose();
    unitPrice.dispose();
  }
}

class _InvoiceInstallmentDraft {
  _InvoiceInstallmentDraft(this.dueDate)
      : amount = TextEditingController(text: '0');

  String dueDate;
  final TextEditingController amount;
  String method = 'CASH';
  bool isPaid = false;

  void dispose() => amount.dispose();
}
