import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class RegistrationsScreen extends StatefulWidget {
  const RegistrationsScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
  });

  final PortalRepository repository;
  final int refreshVersion;

  @override
  State<RegistrationsScreen> createState() => _RegistrationsScreenState();
}

class _RegistrationsScreenState extends State<RegistrationsScreen> {
  final TextEditingController _searchController = TextEditingController();
  RegistrationFilters _filters = RegistrationFilters.initial();
  List<PackageRegistrationRow> _rows = const [];
  List<PackageOption> _packages = const [];
  Map<String, Set<String>> _canceledSessions = const {};
  Timer? _searchDebounce;
  bool _loading = true;
  String? _error;
  String _categoryFilter = 'ALL';

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_handleSearchChanged);
    unawaited(_loadPackages());
    unawaited(_loadRegistrations());
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.removeListener(_handleSearchChanged);
    _searchController.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant RegistrationsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_loadRegistrations());
    }
  }

  Future<void> _loadPackages() async {
    try {
      final packages = await widget.repository.fetchPackages();
      if (!mounted) return;
      setState(() {
        _packages = packages;
      });
    } catch (_) {}
  }

  Future<void> _loadRegistrations() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final results = await Future.wait<dynamic>([
        widget.repository.fetchRegistrations(_filters),
        widget.repository.fetchCanceledSessionsByPackage(
          packageName:
              _filters.packageName.isEmpty ? null : _filters.packageName,
          startDate: _filters.resolvedStartDate,
          endDate: _filters.resolvedEndDate,
        ),
      ]);

      if (!mounted) return;
      setState(() {
        _rows = results[0] as List<PackageRegistrationRow>;
        _canceledSessions = results[1] as Map<String, Set<String>>;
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

  void _handleSearchChanged() {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 280), () {
      final text = _searchController.text.trim();
      if (text == _filters.search) return;
      setState(() {
        _filters = _filters.copyWith(search: text);
      });
      unawaited(_loadRegistrations());
    });
  }

  Future<void> _openFiltersSheet() async {
    final result = await showModalBottomSheet<RegistrationFilters>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _RegistrationFiltersSheet(
        initial: _filters,
        packages: _packages.map((item) => item.name).toList(growable: false),
      ),
    );

    if (result == null) return;
    setState(() {
      _filters = result;
    });
    await _loadRegistrations();
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final bottomSpacing = portalBottomSpacing(context);
    final visibleRows = _filteredRows;
    final visiblePackages = _filteredPackages;
    final visibleTotals = _totalsForRows(visibleRows);

    return RefreshIndicator.adaptive(
      onRefresh: _loadRegistrations,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          GlassCard(
            padding: const EdgeInsets.fromLTRB(22, 24, 22, 22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Registrations', style: textTheme.displaySmall),
                const SizedBox(height: 10),
                Text(
                  'Live package registrations with the same package filters, payment totals, and session countdown logic used in the portal.',
                  style: textTheme.bodyLarge?.copyWith(
                    color: AppPalette.ink.withValues(alpha: 0.74),
                  ),
                ),
                const SizedBox(height: 18),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    _RegistrationPill(
                      icon: Icons.category_rounded,
                      label: _categoryLabel(_categoryFilter),
                    ),
                    _RegistrationPill(
                      icon: Icons.sports_basketball_rounded,
                      label: _filters.packageName.isEmpty
                          ? 'All packages'
                          : _filters.packageName,
                    ),
                    _RegistrationPill(
                      icon: Icons.date_range_rounded,
                      label: _registrationRangeLabel(_filters),
                    ),
                    _RegistrationPill(
                      icon: Icons.filter_alt_rounded,
                      label: _filters.activeFilterCount == 0
                          ? 'Default filters'
                          : '${_filters.activeFilterCount} filters applied',
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          TextField(
            controller: _searchController,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded),
              suffixIcon: _searchController.text.isEmpty
                  ? null
                  : IconButton(
                      onPressed: () {
                        _searchController.clear();
                      },
                      icon: const Icon(Icons.close_rounded),
                    ),
              hintText: 'Search by player name, phone, email, or player ID',
            ),
          ),
          const SizedBox(height: 14),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final preset in const [
                  'all',
                  '1week',
                  '1month',
                  '3months',
                  'custom'
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label: Text(_datePresetLabel(preset)),
                      selected: _filters.datePreset == preset,
                      onSelected: (_) {
                        setState(() {
                          _filters = _filters.copyWith(datePreset: preset);
                        });
                        unawaited(_loadRegistrations());
                      },
                    ),
                  ),
                FilledButton.tonalIcon(
                  onPressed: _openFiltersSheet,
                  icon: const Icon(Icons.tune_rounded),
                  label: Text(_filters.activeFilterCount == 0
                      ? 'Filters'
                      : 'Filters (${_filters.activeFilterCount})'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final category in _registrationCategories)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label: Text(_categoryLabel(category)),
                      selected: _categoryFilter == category,
                      onSelected: (_) {
                        setState(() {
                          _categoryFilter = category;
                          _filters = _filters.copyWith(packageName: '');
                        });
                        unawaited(_loadRegistrations());
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 10),
                  child: ChoiceChip(
                    label: const Text('All packages'),
                    selected: _filters.packageName.isEmpty,
                    onSelected: (_) {
                      setState(() {
                        _filters = _filters.copyWith(packageName: '');
                      });
                      unawaited(_loadRegistrations());
                    },
                  ),
                ),
                for (final package in visiblePackages)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 210),
                        child: Text(
                          package.name,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      selected: _filters.packageName == package.name,
                      onSelected: (_) {
                        setState(() {
                          _filters =
                              _filters.copyWith(packageName: package.name);
                        });
                        unawaited(_loadRegistrations());
                      },
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          SizedBox(
            height: 178,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                SizedBox(
                  width: 168,
                  child: MetricCard(
                    label: 'Active',
                    value: '${visibleTotals.totalRegistered}',
                    icon: Icons.groups_rounded,
                    tint: AppPalette.cobalt,
                    subtle: 'Not frozen',
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 168,
                  child: MetricCard(
                    label: 'Collected',
                    value: _registrationMoney(visibleTotals.collectedTotal),
                    icon: Icons.account_balance_wallet_rounded,
                    tint: AppPalette.success,
                    subtle: '${visibleTotals.paidCount} fully paid',
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 168,
                  child: MetricCard(
                    label: 'Remaining',
                    value: _registrationMoney(visibleTotals.remainingTotal),
                    icon: Icons.timelapse_rounded,
                    tint: AppPalette.warning,
                    subtle:
                        '${visibleTotals.partialCount} partial / ${visibleTotals.unpaidCount} unpaid',
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 168,
                  child: MetricCard(
                    label: 'Expected',
                    value: _registrationMoney(visibleTotals.expectedTotal),
                    icon: Icons.pie_chart_rounded,
                    tint: AppPalette.electric,
                    subtle: visibleTotals.unpricedRegistered == 0
                        ? 'Live package total'
                        : 'Known price total; excludes ${visibleTotals.unpricedRegistered} for review',
                  ),
                ),
                if (visibleTotals.unpricedRegistered > 0) ...[
                  const SizedBox(width: 12),
                  SizedBox(
                    width: 190,
                    child: MetricCard(
                      label: 'Price review',
                      value: '${visibleTotals.unpricedRegistered}',
                      icon: Icons.price_check_rounded,
                      tint: AppPalette.danger,
                      subtle: 'Active non-camp records have no price set',
                    ),
                  ),
                ],
                const SizedBox(width: 12),
                SizedBox(
                  width: 190,
                  child: MetricCard(
                    label: 'Credit / overpaid',
                    value: _registrationMoney(
                      (visibleTotals.pricedCollectedTotal -
                              visibleTotals.expectedTotal)
                          .clamp(0, 999999),
                    ),
                    icon: Icons.receipt_long_rounded,
                    tint: AppPalette.sky,
                    subtle: 'Current-cycle receipts above price',
                  ),
                ),
                if (visibleTotals.frozenRegistered > 0) ...[
                  const SizedBox(width: 12),
                  SizedBox(
                    width: 210,
                    child: MetricCard(
                      label: 'Frozen',
                      value: '${visibleTotals.frozenRegistered}',
                      icon: Icons.pause_circle_outline_rounded,
                      tint: AppPalette.secondaryInk,
                      subtle:
                          '${_registrationMoney(visibleTotals.frozenCollectedTotal)} collected / ${_registrationMoney(visibleTotals.frozenExpectedTotal)} expected',
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (_loading && _rows.isEmpty)
            const _RegistrationLoading(message: 'Loading registrations...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load registrations',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_loadRegistrations()),
            )
          else
            _buildRegistrationsList(visibleRows),
        ],
      ),
    );
  }

  Widget _buildRegistrationsList(List<PackageRegistrationRow> rows) {
    if (rows.isEmpty) {
      return EmptyStateView(
        title: 'No registrations matched',
        message: 'Try a different category, package, or wider date window.',
        icon: Icons.app_registration_rounded,
        actionLabel: 'Clear search',
        onAction: () {
          _searchController.clear();
        },
      );
    }

    return Column(
      children: [
        for (var index = 0; index < rows.length; index++) ...[
          _RegistrationCard(
            row: rows[index],
            remainingSummary: _remainingSummary(rows[index], _canceledSessions),
            onTap: () => _showRegistrationDetails(rows[index]),
          ),
          if (index != rows.length - 1) const SizedBox(height: 12),
        ],
      ],
    );
  }

  List<PackageRegistrationRow> get _filteredRows {
    if (_categoryFilter == 'ALL') return _rows;
    return _rows
        .where((row) => _packageNameMatchesCategory(row.packageName))
        .toList(growable: false);
  }

  List<PackageOption> get _filteredPackages {
    if (_categoryFilter == 'ALL') return _packages;
    return _packages.where(_packageMatchesCategory).toList(growable: false);
  }

  bool _packageMatchesCategory(PackageOption package) {
    if (_categoryFilter == 'SUMMER_CAMP') {
      return isSummerCampPackageName(package.name);
    }
    if (isSummerCampPackageName(package.name)) return false;
    final sportType = package.sportType.trim().toUpperCase();
    final packageName = package.name.trim().toUpperCase();
    return sportType == _categoryFilter ||
        packageName.contains(_categoryFilter);
  }

  bool _packageNameMatchesCategory(String packageName) {
    if (_categoryFilter == 'SUMMER_CAMP') {
      return isSummerCampPackageName(packageName);
    }
    if (isSummerCampPackageName(packageName)) return false;
    return packageName.trim().toUpperCase().contains(_categoryFilter);
  }

  Future<void> _showEditRegistration(PackageRegistrationRow row) async {
    final name = TextEditingController(text: row.customerName);
    final phone = TextEditingController(text: row.customerPhone);
    final email = TextEditingController(text: row.customerEmail ?? '');
    final price =
        TextEditingController(text: row.basePriceJod.toStringAsFixed(0));
    final sessions =
        TextEditingController(text: row.sessionsLeft?.toString() ?? '');
    var frozen = row.isFrozen;
    try {
      final result = await showDialog<JsonMap>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (dialogContext, setDialogState) => AlertDialog(
            title: const Text('Edit registration'),
            content: SizedBox(
              width: 440,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextField(
                        controller: name,
                        decoration:
                            const InputDecoration(labelText: 'Player name')),
                    const SizedBox(height: 10),
                    TextField(
                        controller: phone,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(labelText: 'Phone')),
                    const SizedBox(height: 10),
                    TextField(
                        controller: email,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(labelText: 'Email')),
                    const SizedBox(height: 10),
                    TextField(
                      controller: price,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                          labelText: 'Base price (JOD)',
                          helperText: row.discountType == 'NONE'
                              ? 'Final price will match this amount.'
                              : 'Current discount will be preserved.'),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                        controller: sessions,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                            labelText:
                                'Sessions left (leave blank for automatic)')),
                    const SizedBox(height: 8),
                    SwitchListTile.adaptive(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Freeze registration'),
                      subtitle: const Text('Pause the session countdown'),
                      value: frozen,
                      onChanged: (value) =>
                          setDialogState(() => frozen = value),
                    ),
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  child: const Text('Cancel')),
              FilledButton(
                  onPressed: () {
                    final base = int.tryParse(price.text.trim());
                    final sessionsText = sessions.text.trim();
                    if (name.text.trim().isEmpty ||
                        phone.text.trim().isEmpty ||
                        base == null ||
                        base < 0 ||
                        (sessionsText.isNotEmpty &&
                            (int.tryParse(sessionsText) == null ||
                                int.parse(sessionsText) < 0))) {
                      return;
                    }
                    Navigator.of(dialogContext).pop(<String, dynamic>{
                      'customerName': name.text.trim(),
                      'customerPhone': phone.text.trim(),
                      'customerEmail':
                          email.text.trim().isEmpty ? null : email.text.trim(),
                      'basePriceJod': base,
                      'discountType': row.discountType,
                      'discountValue': row.discountValue,
                      'discountReason': row.discountReason,
                      'sessionsLeft':
                          sessionsText.isEmpty ? null : int.parse(sessionsText),
                      'isFrozen': frozen,
                    });
                  },
                  child: const Text('Save changes')),
            ],
          ),
        ),
      );
      if (result == null) return;
      final message = await widget.repository
          .updateRegistration(registrationId: row.id, data: result);
      if (!mounted) return;
      _showMessage(message);
      await _loadRegistrations();
    } catch (error) {
      if (mounted) {
        _showMessage(error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      name.dispose();
      phone.dispose();
      email.dispose();
      price.dispose();
      sessions.dispose();
    }
  }

  Future<void> _showRegistrationPayment(PackageRegistrationRow row) async {
    if (_hasMissingPrice(row)) {
      _showMessage(
          'Set the price first so payment status and balance stay accurate.');
      return;
    }
    final amount = TextEditingController(
      text: math.max(0, row.finalPriceJod - row.collected).round().toString(),
    );
    final note = TextEditingController();
    var method = 'CASH';
    try {
      final result = await showDialog<JsonMap>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (dialogContext, setDialogState) => AlertDialog(
            title: const Text('Record payment'),
            content: SizedBox(
              width: 420,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                TextField(
                    controller: amount,
                    keyboardType: TextInputType.number,
                    decoration:
                        const InputDecoration(labelText: 'Amount paid (JOD)')),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: method,
                  decoration:
                      const InputDecoration(labelText: 'Payment method'),
                  items: const [
                    DropdownMenuItem(value: 'CASH', child: Text('Cash')),
                    DropdownMenuItem(value: 'CARD', child: Text('Card')),
                    DropdownMenuItem(
                        value: 'TRANSFER', child: Text('Transfer')),
                    DropdownMenuItem(value: 'OTHER', child: Text('Other')),
                  ],
                  onChanged: (value) =>
                      setDialogState(() => method = value ?? 'CASH'),
                ),
                const SizedBox(height: 12),
                TextField(
                    controller: note,
                    maxLines: 2,
                    decoration: const InputDecoration(
                        labelText: 'Private receipt note')),
              ]),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  child: const Text('Cancel')),
              FilledButton(
                  onPressed: () {
                    final parsed = int.tryParse(amount.text.trim());
                    if (parsed == null ||
                        parsed < 0 ||
                        note.text.trim().isEmpty) {
                      return;
                    }
                    Navigator.of(dialogContext).pop({
                      'amountPaid': parsed,
                      'paymentMethod': method,
                      'privateNote': note.text.trim()
                    });
                  },
                  child: const Text('Record payment')),
            ],
          ),
        ),
      );
      if (result == null) return;
      final message = await widget.repository.recordRegistrationPayment(
        registrationId: row.id,
        amountPaid: (result['amountPaid'] as num).toDouble(),
        paymentMethod: result['paymentMethod'] as String,
        privateNote: result['privateNote'] as String,
      );
      if (!mounted) return;
      _showMessage(message);
      await _loadRegistrations();
    } catch (error) {
      if (mounted) {
        _showMessage(error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      amount.dispose();
      note.dispose();
    }
  }

  Future<void> _addRegistrationSession(PackageRegistrationRow row) async {
    final reason = TextEditingController();
    try {
      final result = await showDialog<String>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Add one session'),
          content: TextField(
              controller: reason,
              maxLines: 3,
              decoration:
                  const InputDecoration(labelText: 'Reason for adjustment')),
          actions: [
            TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () {
                  if (reason.text.trim().isEmpty) return;
                  Navigator.of(dialogContext).pop(reason.text.trim());
                },
                child: const Text('Add session')),
          ],
        ),
      );
      if (result == null) return;
      final message = await widget.repository
          .addRegistrationSession(registrationId: row.id, reason: result);
      if (!mounted) return;
      _showMessage(message);
      await _loadRegistrations();
    } catch (error) {
      if (mounted) {
        _showMessage(error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      reason.dispose();
    }
  }

  Future<void> _markRegistrationUnpaid(PackageRegistrationRow row) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Mark current cycle unpaid?'),
        content: const Text(
            'Active receipts in this cycle will be voided. Previous cycles will remain unchanged.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Keep payment')),
          FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: const Text('Mark unpaid')),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      final message = await widget.repository.markRegistrationUnpaid(
          registrationId: row.id,
          reason: 'Marked unpaid from Portal tablet app');
      if (!mounted) return;
      _showMessage(message);
      await _loadRegistrations();
    } catch (error) {
      if (mounted) {
        _showMessage(error.toString().replaceFirst('Exception: ', ''));
      }
    }
  }

  void _showMessage(String message) {
    final messenger = ScaffoldMessenger.of(context);
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
          content: Text(message), behavior: SnackBarBehavior.floating));
  }

  _VisibleRegistrationTotals _totalsForRows(List<PackageRegistrationRow> rows) {
    var active = 0;
    var frozen = 0;
    var paid = 0;
    var partial = 0;
    var unpaid = 0;
    var unpriced = 0;
    var expected = 0.0;
    var collected = 0.0;
    var pricedCollected = 0.0;
    var frozenExpected = 0.0;
    var frozenCollected = 0.0;
    var frozenRemaining = 0.0;
    for (final row in rows) {
      if (row.isFrozen) {
        frozen += 1;
        frozenExpected += row.finalPriceJod;
        frozenCollected += row.collected;
        frozenRemaining += math.max(0, row.finalPriceJod - row.collected);
        continue;
      }
      active += 1;
      collected += row.collected;
      if (_hasMissingPrice(row)) {
        unpriced += 1;
        continue;
      }
      expected += row.finalPriceJod;
      pricedCollected += row.collected;
      if (row.isPaid && row.finalPriceJod > 0) {
        paid += 1;
      } else if (row.collected > 0) {
        partial += 1;
      } else {
        unpaid += 1;
      }
    }

    return _VisibleRegistrationTotals(
      totalRegistered: active,
      paidCount: paid,
      partialCount: partial,
      unpaidCount: unpaid,
      unpricedRegistered: unpriced,
      expectedTotal: expected,
      collectedTotal: collected,
      pricedCollectedTotal: pricedCollected,
      remainingTotal: (expected - pricedCollected).clamp(0, 999999).toDouble(),
      frozenRegistered: frozen,
      frozenExpectedTotal: frozenExpected,
      frozenCollectedTotal: frozenCollected,
      frozenRemainingTotal: frozenRemaining,
    );
  }

  Future<void> _showRegistrationDetails(PackageRegistrationRow row) async {
    final remaining = _remainingSummary(row, _canceledSessions);
    await showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      builder: (context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(row.customerName,
                  style: Theme.of(context).textTheme.headlineMedium),
              const SizedBox(height: 8),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  StatusBadge(
                      label: _paymentStatusLabel(row),
                      color: _paymentStatusColor(_paymentStatusLabel(row))),
                  StatusBadge(label: remaining.primary, color: remaining.color),
                  StatusBadge(
                      label: row.packageName, color: AppPalette.electric),
                ],
              ),
              const SizedBox(height: 20),
              DetailLine(label: 'Package', value: row.packageName),
              DetailLine(
                  label: 'Plan label', value: row.planLabel ?? row.packageName),
              DetailLine(label: 'Phone', value: row.customerPhone),
              DetailLine(
                  label: 'Email', value: row.customerEmail ?? 'Not provided'),
              DetailLine(
                  label: 'Player code', value: row.playerCode ?? 'Pending'),
              DetailLine(label: 'Cycle', value: '${row.currentCycle ?? 1}'),
              DetailLine(
                  label: 'Base price',
                  value: _registrationMoney(row.basePriceJod)),
              DetailLine(
                  label: 'Final price',
                  value: _hasMissingPrice(row)
                      ? 'Not recorded · needs review'
                      : _registrationMoney(row.finalPriceJod)),
              DetailLine(
                  label: 'Collected', value: _registrationMoney(row.collected)),
              DetailLine(
                  label: 'Starts',
                  value:
                      _registrationDate(row.periodStartsAt ?? row.createdAt)),
              DetailLine(
                  label: 'Ends',
                  value: _registrationDate(row.periodEndsAt ?? '')),
              DetailLine(label: 'Remaining', value: remaining.primary),
              if (remaining.secondary.isNotEmpty)
                DetailLine(label: 'Detail', value: remaining.secondary),
              if (row.discountType != 'NONE')
                DetailLine(
                  label: 'Discount',
                  value:
                      '${row.discountType} ${row.discountValue?.toStringAsFixed(0) ?? ''} ${row.discountReason ?? ''}'
                          .trim(),
                ),
              const SizedBox(height: 18),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  FilledButton.icon(
                    onPressed: _hasMissingPrice(row)
                        ? null
                        : () {
                            Navigator.of(context).pop();
                            unawaited(_showRegistrationPayment(row));
                          },
                    icon: const Icon(Icons.payments_rounded),
                    label: const Text('Record payment'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.of(context).pop();
                      unawaited(_showEditRegistration(row));
                    },
                    icon: const Icon(Icons.edit_rounded),
                    label: const Text('Edit registration'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.of(context).pop();
                      unawaited(_addRegistrationSession(row));
                    },
                    icon: const Icon(Icons.add_circle_outline_rounded),
                    label: const Text('Add session'),
                  ),
                  if (row.isPaid || row.collected > 0)
                    TextButton.icon(
                      onPressed: () {
                        Navigator.of(context).pop();
                        unawaited(_markRegistrationUnpaid(row));
                      },
                      icon: const Icon(Icons.money_off_rounded),
                      label: const Text('Mark unpaid'),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RegistrationCard extends StatelessWidget {
  const _RegistrationCard({
    required this.row,
    required this.remainingSummary,
    required this.onTap,
  });

  final PackageRegistrationRow row;
  final _RemainingSummary remainingSummary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(30),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          row.packageName,
                          style: textTheme.titleLarge
                              ?.copyWith(fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          row.customerName,
                          style: textTheme.bodyLarge
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${row.customerPhone} · ${_registrationDate(row.periodStartsAt ?? row.createdAt)}',
                          style: textTheme.bodyMedium?.copyWith(
                            color: AppPalette.ink.withValues(alpha: 0.7),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Icon(
                    Icons.chevron_right_rounded,
                    color: AppPalette.ink.withValues(alpha: 0.36),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  StatusBadge(
                    label: _paymentStatusLabel(row),
                    color: _paymentStatusColor(_paymentStatusLabel(row)),
                  ),
                  StatusBadge(
                    label: remainingSummary.primary,
                    color: remainingSummary.color,
                  ),
                  if ((row.playerCode ?? '').trim().isNotEmpty)
                    StatusBadge(
                        label: 'ID ${row.playerCode}',
                        color: AppPalette.cobalt),
                ],
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: _RegistrationFact(
                      label: 'Final price',
                      value: _hasMissingPrice(row)
                          ? 'Review'
                          : _registrationMoney(row.finalPriceJod),
                    ),
                  ),
                  Expanded(
                    child: _RegistrationFact(
                      label: 'Collected',
                      value: _registrationMoney(row.collected),
                    ),
                  ),
                  Expanded(
                    child: _RegistrationFact(
                      label: 'Cycle',
                      value: '${row.currentCycle ?? 1}',
                    ),
                  ),
                ],
              ),
              if (remainingSummary.secondary.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(
                  remainingSummary.secondary,
                  style: textTheme.bodySmall?.copyWith(
                    color: AppPalette.ink.withValues(alpha: 0.66),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _RegistrationFact extends StatelessWidget {
  const _RegistrationFact({
    required this.label,
    required this.value,
  });

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: textTheme.bodySmall),
        const SizedBox(height: 4),
        Text(
          value,
          style: textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700),
        ),
      ],
    );
  }
}

class _RegistrationPill extends StatelessWidget {
  const _RegistrationPill({
    required this.icon,
    required this.label,
  });

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.78),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppPalette.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: AppPalette.cobalt),
          const SizedBox(width: 8),
          Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: AppPalette.midnight,
                ),
          ),
        ],
      ),
    );
  }
}

class _RegistrationLoading extends StatelessWidget {
  const _RegistrationLoading({
    required this.message,
  });

  final String message;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        children: [
          const CircularProgressIndicator.adaptive(),
          const SizedBox(height: 18),
          Text(
            message,
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ],
      ),
    );
  }
}

class _RegistrationFiltersSheet extends StatefulWidget {
  const _RegistrationFiltersSheet({
    required this.initial,
    required this.packages,
  });

  final RegistrationFilters initial;
  final List<String> packages;

  @override
  State<_RegistrationFiltersSheet> createState() =>
      _RegistrationFiltersSheetState();
}

class _RegistrationFiltersSheetState extends State<_RegistrationFiltersSheet> {
  late RegistrationFilters _draft;

  @override
  void initState() {
    super.initState();
    _draft = widget.initial;
  }

  Future<void> _pickDate({required bool isStart}) async {
    final current = isStart ? _draft.customStartDate : _draft.customEndDate;
    final initial = DateTime.tryParse(current) ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2024),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked == null) return;
    setState(() {
      if (isStart) {
        _draft = _draft.copyWith(customStartDate: localDateInput(picked));
      } else {
        _draft = _draft.copyWith(customEndDate: localDateInput(picked));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        0,
        20,
        MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Registration filters',
                style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 8),
            Text(
              'Use the same package and date windows as the portal list.',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: AppPalette.ink.withValues(alpha: 0.72),
                  ),
            ),
            const SizedBox(height: 20),
            DropdownButtonFormField<String>(
              initialValue:
                  _draft.packageName.isEmpty ? 'ALL' : _draft.packageName,
              decoration: const InputDecoration(labelText: 'Package'),
              items: [
                const DropdownMenuItem(
                    value: 'ALL', child: Text('All packages')),
                ...widget.packages.map(
                    (item) => DropdownMenuItem(value: item, child: Text(item))),
              ],
              onChanged: (value) {
                if (value == null) return;
                setState(() {
                  _draft =
                      _draft.copyWith(packageName: value == 'ALL' ? '' : value);
                });
              },
            ),
            const SizedBox(height: 14),
            DropdownButtonFormField<String>(
              initialValue: _draft.datePreset,
              decoration: const InputDecoration(labelText: 'Date window'),
              items: const [
                DropdownMenuItem(value: 'all', child: Text('All time')),
                DropdownMenuItem(value: '1week', child: Text('Last 7 days')),
                DropdownMenuItem(value: '1month', child: Text('Last month')),
                DropdownMenuItem(
                    value: '3months', child: Text('Last 3 months')),
                DropdownMenuItem(
                    value: '6months', child: Text('Last 6 months')),
                DropdownMenuItem(value: '1year', child: Text('Last year')),
                DropdownMenuItem(value: 'custom', child: Text('Custom range')),
              ],
              onChanged: (value) {
                if (value == null) return;
                setState(() {
                  _draft = _draft.copyWith(datePreset: value);
                });
              },
            ),
            if (_draft.datePreset == 'custom') ...[
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _pickDate(isStart: true),
                      icon: const Icon(Icons.date_range_rounded),
                      label: Text(
                        _draft.customStartDate.isEmpty
                            ? 'Start date'
                            : _draft.customStartDate,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _pickDate(isStart: false),
                      icon: const Icon(Icons.date_range_rounded),
                      label: Text(
                        _draft.customEndDate.isEmpty
                            ? 'End date'
                            : _draft.customEndDate,
                      ),
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 22),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(context)
                        .pop(RegistrationFilters.initial()),
                    child: const Text('Reset'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FilledButton(
                    onPressed: () => Navigator.of(context).pop(_draft),
                    child: const Text('Apply'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _VisibleRegistrationTotals {
  const _VisibleRegistrationTotals({
    required this.totalRegistered,
    required this.paidCount,
    required this.partialCount,
    required this.unpaidCount,
    required this.unpricedRegistered,
    required this.expectedTotal,
    required this.collectedTotal,
    required this.pricedCollectedTotal,
    required this.remainingTotal,
    required this.frozenRegistered,
    required this.frozenExpectedTotal,
    required this.frozenCollectedTotal,
    required this.frozenRemainingTotal,
  });

  final int totalRegistered;
  final int paidCount;
  final int partialCount;
  final int unpaidCount;
  final int unpricedRegistered;
  final double expectedTotal;
  final double collectedTotal;
  final double pricedCollectedTotal;
  final double remainingTotal;
  final int frozenRegistered;
  final double frozenExpectedTotal;
  final double frozenCollectedTotal;
  final double frozenRemainingTotal;
}

class _RemainingSummary {
  const _RemainingSummary({
    required this.primary,
    required this.secondary,
    required this.color,
  });

  final String primary;
  final String secondary;
  final Color color;
}

_RemainingSummary _remainingSummary(
  PackageRegistrationRow row,
  Map<String, Set<String>> canceledDatesByPackage,
) {
  if (row.isFrozen) {
    return const _RemainingSummary(
      primary: 'Frozen',
      secondary: 'Countdown paused',
      color: AppPalette.electric,
    );
  }

  final sessions = _sessionsRemaining(row, canceledDatesByPackage);
  if (sessions != null) {
    if (sessions.remaining <= 0) {
      return const _RemainingSummary(
        primary: 'No sessions',
        secondary: 'Cycle has no scheduled sessions left',
        color: AppPalette.danger,
      );
    }

    final end = _periodEnd(row);
    return _RemainingSummary(
      primary: '${sessions.remaining}/${sessions.total} sessions',
      secondary:
          end == null ? '' : 'Ends ${_registrationDate(end.toIso8601String())}',
      color: AppPalette.success,
    );
  }

  final days = _daysRemaining(row);
  if (days == null) {
    return const _RemainingSummary(
      primary: 'Not tracked',
      secondary: '',
      color: AppPalette.ink,
    );
  }

  if (days == 0) {
    return const _RemainingSummary(
      primary: 'Expired',
      secondary: 'Cycle ended',
      color: AppPalette.danger,
    );
  }

  final end = _periodEnd(row);
  return _RemainingSummary(
    primary: '$days day${days == 1 ? '' : 's'}',
    secondary:
        end == null ? '' : 'Ends ${_registrationDate(end.toIso8601String())}',
    color: AppPalette.success,
  );
}

class _SessionCounter {
  const _SessionCounter({
    required this.remaining,
    required this.total,
  });

  final int remaining;
  final int total;
}

_SessionCounter? _sessionsRemaining(
  PackageRegistrationRow row,
  Map<String, Set<String>> canceledDatesByPackage,
) {
  final schedule = _packageSchedule(row.packageName);
  final start = _cycleStart(row);
  final end = _periodEnd(row);
  if (start == null || end == null) return null;

  final now = row.isFrozen && row.frozenAt != null
      ? DateTime.tryParse(row.frozenAt!)?.toLocal() ?? DateTime.now()
      : DateTime.now();
  final effectiveNow = now.isAfter(end) ? end : now;
  final total = row.sessionsLeft ?? schedule?.$1;
  if (total == null || total <= 0) return null;
  if (row.sessionsUsedOverride == null &&
      schedule == null &&
      row.sessionsPerWeek == null) {
    return null;
  }

  final effectiveDays = schedule == null
      ? null
      : row.sessionsPerWeek == null
          ? schedule.$2
          : schedule.$2
              .take(
                row.sessionsPerWeek!.clamp(1, schedule.$2.length).toInt(),
              )
              .toList();
  final scheduledCount = effectiveDays != null
      ? _countScheduledSessions(start, effectiveNow, effectiveDays)
      : row.sessionsPerWeek == null
          ? 0
          : _countSessionsByWeeklyRate(
              start,
              effectiveNow,
              row.sessionsPerWeek!,
            );
  final canceled = canceledDatesByPackage[row.packageName] ?? const <String>{};

  var canceledInRange = 0;
  final effectiveDaySet = effectiveDays?.toSet();
  for (var cursor = DateTime(start.year, start.month, start.day);
      !cursor.isAfter(effectiveNow);
      cursor = cursor.add(const Duration(days: 1))) {
    if (effectiveDaySet?.contains(cursor.weekday % 7) == true &&
        canceled.contains(localDateInput(cursor))) {
      canceledInRange += 1;
    }
  }

  final scheduledUsed =
      effectiveDays == null ? scheduledCount : scheduledCount - canceledInRange;
  final used =
      (row.sessionsUsedOverride ?? scheduledUsed).clamp(0, total).toInt();
  final remaining = (total - used + row.sessionsBonus).clamp(0, 999).toInt();
  return _SessionCounter(remaining: remaining, total: total);
}

int _countSessionsByWeeklyRate(
  DateTime start,
  DateTime end,
  int sessionsPerWeek,
) {
  if (end.isBefore(start)) return 0;
  final rate = sessionsPerWeek.clamp(1, 7).toInt();
  var count = 0;
  var offset = 0;
  for (var day = DateTime(start.year, start.month, start.day);
      !day.isAfter(DateTime(end.year, end.month, end.day));
      day = day.add(const Duration(days: 1))) {
    if (offset % 7 < rate) count++;
    offset++;
  }
  return count;
}

(int, List<int>)? _packageSchedule(String packageName) {
  final name = packageName.trim();
  final baseName = name
      .replaceAll(RegExp(r'\s*-\s*\d+\s+Months?$', caseSensitive: false), '')
      .trim();
  if (baseName.startsWith('Basketball - ')) {
    if (baseName.contains('Private') || baseName.contains('Small Groups')) {
      return null;
    }
    return (12, [6, 1, 3, 5]);
  }
  if (baseName == 'Gymnastics Package A') return (12, [0, 2, 4]);
  if (baseName == 'Gymnastics Package B') return (8, [0, 2]);
  if (baseName == 'Gymnastics Package C') return (18, [0, 2, 4]);
  if (baseName == 'Gymnastics Package D') return (12, [0, 2]);
  if (baseName.startsWith('Volleyball')) return (10, [6, 2, 0]);
  return null;
}

int _countScheduledSessions(
    DateTime start, DateTime end, List<int> daysOfWeek) {
  final daySet = daysOfWeek.toSet();
  var count = 0;
  for (var cursor = DateTime(start.year, start.month, start.day);
      !cursor.isAfter(end);
      cursor = cursor.add(const Duration(days: 1))) {
    if (daySet.contains(cursor.weekday % 7)) count += 1;
  }
  return count;
}

DateTime? _periodEnd(PackageRegistrationRow row) {
  if ((row.periodEndsAt ?? '').trim().isNotEmpty) {
    return DateTime.tryParse(row.periodEndsAt!)?.toLocal();
  }
  final cycleStart = (row.periodStartsAt ?? '').trim().isNotEmpty
      ? DateTime.tryParse(row.periodStartsAt!)?.toLocal()
      : DateTime.tryParse(row.createdAt)?.toLocal();
  if (cycleStart == null) return null;
  return DateTime(
    cycleStart.year,
    cycleStart.month + (row.durationMonths <= 0 ? 1 : row.durationMonths),
    cycleStart.day,
    cycleStart.hour,
    cycleStart.minute,
    cycleStart.second,
    cycleStart.millisecond,
    cycleStart.microsecond,
  );
}

DateTime? _cycleStart(PackageRegistrationRow row) {
  if ((row.periodStartsAt ?? '').trim().isNotEmpty) {
    return DateTime.tryParse(row.periodStartsAt!)?.toLocal();
  }
  if ((row.cycleStartedAt ?? '').trim().isNotEmpty) {
    return DateTime.tryParse(row.cycleStartedAt!)?.toLocal();
  }
  return DateTime.tryParse(row.createdAt)?.toLocal();
}

int? _daysRemaining(PackageRegistrationRow row) {
  final end = _periodEnd(row);
  if (end == null) return null;
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);
  final target = DateTime(end.year, end.month, end.day);
  final diff = target.difference(today).inDays;
  return diff <= 0 ? 0 : diff;
}

String _paymentStatusLabel(PackageRegistrationRow row) {
  if (_hasMissingPrice(row)) return 'Price review';
  if (row.isPaid) return 'Paid';
  if (row.collected > 0) return 'Partial';
  return 'Unpaid';
}

bool _hasMissingPrice(PackageRegistrationRow row) =>
    !row.isFrozen &&
    !isSummerCampPackageName(row.packageName) &&
    row.basePriceJod <= 0 &&
    row.finalPriceJod <= 0 &&
    row.discountType == 'NONE';

Color _paymentStatusColor(String label) {
  switch (label) {
    case 'Paid':
      return AppPalette.success;
    case 'Partial':
      return AppPalette.warning;
    case 'Price review':
      return AppPalette.danger;
    default:
      return AppPalette.danger;
  }
}

const List<String> _registrationCategories = [
  'ALL',
  'BASKETBALL',
  'GYMNASTICS',
  'VOLLEYBALL',
  'SUMMER_CAMP',
];

String _categoryLabel(String value) {
  switch (value) {
    case 'ALL':
      return 'All categories';
    case 'BASKETBALL':
      return 'Basketball';
    case 'GYMNASTICS':
      return 'Gymnastics';
    case 'VOLLEYBALL':
      return 'Volleyball';
    case 'SUMMER_CAMP':
      return 'Summer Camp';
    default:
      return value;
  }
}

String _registrationMoney(double value) {
  return 'JOD ${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 2)}';
}

String _registrationDate(String iso) {
  final parsed = DateTime.tryParse(iso)?.toLocal();
  if (parsed == null) return iso.isEmpty ? 'Not set' : iso;
  return '${parsed.day}/${parsed.month}/${parsed.year}';
}

String _datePresetLabel(String preset) {
  switch (preset) {
    case '1week':
      return '7D';
    case '1month':
      return '1M';
    case '3months':
      return '3M';
    case 'custom':
      return 'Custom';
    default:
      return 'All';
  }
}

String _registrationRangeLabel(RegistrationFilters filters) {
  if (filters.datePreset == 'custom') {
    final start =
        filters.customStartDate.isEmpty ? 'Start' : filters.customStartDate;
    final end = filters.customEndDate.isEmpty ? 'End' : filters.customEndDate;
    return '$start to $end';
  }
  switch (filters.datePreset) {
    case '1week':
      return 'Last 7 days';
    case '1month':
      return 'Last month';
    case '3months':
      return 'Last 3 months';
    case '6months':
      return 'Last 6 months';
    case '1year':
      return 'Last year';
    default:
      return 'All time';
  }
}
