import 'dart:async';

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class PortalOverviewScreen extends StatefulWidget {
  const PortalOverviewScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    required this.onOpenTab,
    required this.onOpenMoreSection,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final ValueChanged<int> onOpenTab;
  final ValueChanged<String> onOpenMoreSection;

  @override
  State<PortalOverviewScreen> createState() => _PortalOverviewScreenState();
}

class _PortalOverviewScreenState extends State<PortalOverviewScreen> {
  BookingOverviewResponse? _bookings;
  RegistrationTotals? _registrations;
  List<CompetitionRegistrationRow> _competitions = const [];
  List<PackageRegistrationRow> _summerCamp = const [];
  int _memberRegistrationCount = 0;
  List<GuestAccountRow> _guests = const [];
  List<CoachRow> _coaches = const [];
  List<ClassRow> _classes = const [];
  List<InventoryItemRow> _inventory = const [];
  List<StaffTaskRow> _tasks = const [];
  List<JsonMap> _invoices = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant PortalOverviewScreen oldWidget) {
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
      final now = DateTime.now();
      final today = DateTime(now.year, now.month, now.day);
      final todayKey = localDateInput(today);
      final nextWeekKey = localDateInput(today.add(const Duration(days: 7)));
      final results = await Future.wait<dynamic>([
        widget.repository.fetchBookingsOverview(
          BookingFilters.initial().copyWith(
            view: 'custom',
            startDate: todayKey,
            endDate: nextWeekKey,
          ),
        ),
        widget.repository
            .fetchRegistrationTotals(RegistrationFilters.initial()),
        widget.repository.fetchCompetitions(CompetitionFilters.initial()),
        widget.repository.fetchRegistrations(RegistrationFilters.initial()),
        widget.repository.fetchGuestAccounts(),
        widget.repository.fetchCoaches(),
        widget.repository.fetchClasses(),
        widget.repository.fetchInventory(),
        widget.repository.fetchStaffTasks(),
        widget.repository.fetchFinanceRows(FinanceResource.invoices),
      ]);
      if (!mounted) return;
      final registrations = results[3] as List<PackageRegistrationRow>;
      setState(() {
        _bookings = results[0] as BookingOverviewResponse;
        _registrations = results[1] as RegistrationTotals;
        _competitions = results[2] as List<CompetitionRegistrationRow>;
        _summerCamp = registrations
            .where((row) => isSummerCampPackageName(row.packageName))
            .toList(growable: false);
        _memberRegistrationCount = registrations
            .where((row) => !isSummerCampPackageName(row.packageName))
            .length;
        _guests = results[4] as List<GuestAccountRow>;
        _coaches = results[5] as List<CoachRow>;
        _classes = results[6] as List<ClassRow>;
        _inventory = results[7] as List<InventoryItemRow>;
        _tasks = results[8] as List<StaffTaskRow>;
        _invoices = results[9] as List<JsonMap>;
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
    final textTheme = Theme.of(context).textTheme;
    final now = DateTime.now();
    final todayStart = DateTime(now.year, now.month, now.day);
    final tomorrow = todayStart.add(const Duration(days: 1));
    final bookingsToday =
        (_bookings?.bookings ?? const <BookingOverviewRow>[]).where((row) {
      final start = DateTime.tryParse(row.startTime)?.toLocal();
      return start != null &&
          !start.isBefore(todayStart) &&
          start.isBefore(tomorrow);
    }).toList(growable: false);
    final pendingBookings = bookingsToday
        .where((row) => row.status.toUpperCase() == 'PENDING')
        .length;
    final outstandingInvoices = _invoices.where((row) {
      final status = readString(row['status']).toUpperCase();
      return const {'DRAFT', 'SENT', 'OVERDUE'}.contains(status);
    }).toList(growable: false);
    final outstandingAmount = outstandingInvoices.fold<double>(
      0,
      (total, row) => total + readDouble(row['amount']),
    );
    final openTasks = _tasks
        .where((task) => const {'OPEN', 'IN_PROGRESS'}.contains(task.status))
        .toList(growable: false);
    final todayDate = DateTime(now.year, now.month, now.day);
    final upcomingClasses = _classes.where((row) {
      final start = DateTime.tryParse(row.startTime)?.toLocal();
      return start != null && !start.isBefore(todayDate);
    }).toList(growable: false)
      ..sort((a, b) => a.startTime.compareTo(b.startTime));
    final lowInventory = _inventory
        .where((item) =>
            const {'LOW', 'OUT_OF_STOCK'}.contains(item.status.toUpperCase()))
        .take(5)
        .toList(growable: false);
    final unpaidRegistrations = (_registrations?.partialCount ?? 0) +
        (_registrations?.unpaidCount ?? 0);
    final unpaidCompetitions = _competitions.where((row) => !row.isPaid).length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(28),
            child: Stack(
              children: [
                const Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          AppPalette.midnight,
                          AppPalette.cobalt,
                          AppPalette.electric,
                        ],
                        stops: [0, 0.58, 1],
                      ),
                    ),
                  ),
                ),
                Positioned.fill(
                  child: Stack(
                    children: [
                      Positioned(
                        right: -48,
                        top: -112,
                        child: Container(
                          width: 280,
                          height: 280,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: Colors.white.withValues(alpha: 0.09),
                          ),
                        ),
                      ),
                      Positioned(
                        right: 164,
                        bottom: -126,
                        child: Container(
                          width: 220,
                          height: 220,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: AppPalette.sky.withValues(alpha: 0.12),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(22),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(99),
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.24),
                          ),
                        ),
                        child: Text(
                          'Infinity Portal',
                          style: textTheme.bodySmall?.copyWith(
                            color: Colors.white,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      const SizedBox(height: 22),
                      Text(
                        'Your club, under control.',
                        style: textTheme.displaySmall?.copyWith(
                          color: Colors.white,
                          height: 1.12,
                        ),
                      ),
                      const SizedBox(height: 16),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          if (_error != null)
            EmptyStateView(
              title: 'Overview could not refresh',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_loading && _bookings == null)
            const LoadingBlock(label: 'Connecting to your live portal...')
          else ...[
            LayoutBuilder(
              builder: (context, constraints) {
                final columns = constraints.maxWidth >= 1200
                    ? 5
                    : constraints.maxWidth >= 900
                        ? 3
                        : 2;
                return GridView.count(
                  crossAxisCount: columns,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                  childAspectRatio: constraints.maxWidth >= 900 ? 2.0 : 1.35,
                  children: [
                    _AttentionCard(
                      label: 'Active members',
                      value: '$_memberRegistrationCount',
                      detail: 'registrations',
                      tint: AppPalette.cobalt,
                      icon: Icons.groups_rounded,
                      onTap: () => widget.onOpenMoreSection('members'),
                    ),
                    _AttentionCard(
                      label: 'Summer camp members',
                      value: '${_summerCamp.length}',
                      detail: 'registrations',
                      tint: AppPalette.amber,
                      icon: Icons.wb_sunny_rounded,
                      onTap: () => widget.onOpenTab(2),
                    ),
                    _AttentionCard(
                      label: 'Bookings today',
                      value: '${bookingsToday.length}',
                      detail: '$pendingBookings pending',
                      tint: AppPalette.electric,
                      icon: Icons.calendar_month_rounded,
                      onTap: () => widget.onOpenTab(1),
                    ),
                    _AttentionCard(
                      label: 'Invoices',
                      value: 'JD ${_compactMoney(outstandingAmount)}',
                      detail: '${outstandingInvoices.length} outstanding',
                      tint: AppPalette.amber,
                      icon: Icons.receipt_long_rounded,
                      onTap: () => widget.onOpenMoreSection('financials'),
                    ),
                    _AttentionCard(
                      label: 'Open tasks',
                      value: '${openTasks.length}',
                      detail: 'in progress',
                      tint: AppPalette.danger,
                      icon: Icons.checklist_rounded,
                      onTap: () => widget.onOpenMoreSection('staffTasks'),
                    ),
                    _AttentionCard(
                      label: 'Unpaid',
                      value: '$unpaidRegistrations',
                      detail: 'registrations',
                      tint: AppPalette.electric,
                      icon: Icons.payments_rounded,
                      onTap: () => widget.onOpenTab(2),
                    ),
                    _AttentionCard(
                      label: 'Competition',
                      value: '$unpaidCompetitions',
                      detail: 'not paid',
                      tint: AppPalette.cobalt,
                      icon: Icons.emoji_events_rounded,
                      onTap: () => widget.onOpenTab(4),
                    ),
                    _AttentionCard(
                      label: 'Guests',
                      value: '${_guests.length}',
                      detail: 'accounts',
                      tint: AppPalette.success,
                      icon: Icons.person_pin_circle_rounded,
                      onTap: () => widget.onOpenMoreSection('guests'),
                    ),
                  ],
                );
              },
            ),
            const SizedBox(height: 18),
            _QuickActionGrid(
              onOpenTab: widget.onOpenTab,
              onOpenMoreSection: widget.onOpenMoreSection,
            ),
            const SizedBox(height: 20),
            _DashboardPreviewSection(
              title: 'Upcoming Classes',
              emptyMessage: 'No upcoming classes',
              entries: upcomingClasses.take(5).map((row) {
                final coach = row.coachName;
                final start = DateTime.tryParse(row.startTime)?.toLocal();
                final time = start == null ? '' : _formatTime(start);
                return [
                  row.name,
                  [coach, time]
                      .whereType<String>()
                      .where((v) => v.isNotEmpty)
                      .join(' · ')
                ].where((value) => value.isNotEmpty).join(' · ');
              }).toList(growable: false),
              onTap: () => widget.onOpenMoreSection('classes'),
            ),
            const SizedBox(height: 12),
            _DashboardPreviewSection(
              title: 'Upcoming Bookings',
              emptyMessage: 'No upcoming bookings',
              entries: (_bookings?.bookings ?? const <BookingOverviewRow>[])
                  .take(5)
                  .map((row) {
                final start = DateTime.tryParse(row.startTime)?.toLocal();
                return [
                  row.displayName,
                  row.facilityArea ?? '',
                  if (start != null) _formatTime(start),
                ].where((value) => value.isNotEmpty).join(' · ');
              }).toList(growable: false),
              onTap: () => widget.onOpenTab(1),
            ),
            const SizedBox(height: 12),
            _DashboardPreviewSection(
              title: 'Low Inventory',
              emptyMessage: 'All inventory levels are good',
              entries: lowInventory
                  .map((item) => '${item.name} · ${item.status}')
                  .toList(growable: false),
              onTap: () => widget.onOpenMoreSection('inventory'),
            ),
            const SizedBox(height: 12),
            _DashboardPreviewSection(
              title: 'Open Tasks',
              emptyMessage: 'No open tasks',
              entries: openTasks
                  .take(5)
                  .map((task) => '${task.title} · ${task.status}')
                  .toList(growable: false),
              onTap: () => widget.onOpenMoreSection('staffTasks'),
            ),
            const SizedBox(height: 18),
            Text('Portal Pulse', style: textTheme.titleLarge),
            const SizedBox(height: 12),
            _PulseRow(
              icon: Icons.groups_rounded,
              title: 'Active members',
              value: '$_memberRegistrationCount registrations',
              tint: AppPalette.cobalt,
              onTap: () => widget.onOpenTab(2),
            ),
            const SizedBox(height: 10),
            _PulseRow(
              icon: Icons.sports_basketball_rounded,
              title: 'Summer camp',
              value: '${_summerCamp.length} registrations',
              tint: AppPalette.amber,
              onTap: () => widget.onOpenMoreSection('summer'),
            ),
            const SizedBox(height: 10),
            _PulseRow(
              icon: Icons.groups_rounded,
              title: 'Coaches',
              value: '${_coaches.where((row) => row.isActive).length} visible',
              tint: AppPalette.sky,
              onTap: () => widget.onOpenMoreSection('coaches'),
            ),
            const SizedBox(height: 10),
            _PulseRow(
              icon: Icons.wallet_rounded,
              title: 'Booking collection',
              value: _money(_bookings?.kpis.totalCollected ?? 0),
              tint: AppPalette.success,
              onTap: () => widget.onOpenTab(1),
            ),
          ],
          if (_loading) ...[
            const SizedBox(height: 18),
            const LinearProgressIndicator(),
          ],
        ],
      ),
    );
  }
}

class _DashboardPreviewSection extends StatelessWidget {
  const _DashboardPreviewSection({
    required this.title,
    required this.entries,
    required this.emptyMessage,
    required this.onTap,
  });

  final String title;
  final List<String> entries;
  final String emptyMessage;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: textTheme.titleLarge),
              const SizedBox(height: 10),
              if (entries.isEmpty)
                Text(
                  emptyMessage,
                  style: textTheme.bodyMedium?.copyWith(
                    color: AppPalette.ink.withValues(alpha: 0.7),
                  ),
                )
              else
                for (final entry in entries)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Row(
                      children: [
                        const Icon(Icons.circle,
                            size: 8, color: AppPalette.cobalt),
                        const SizedBox(width: 10),
                        Expanded(
                            child: Text(entry, style: textTheme.bodyMedium)),
                      ],
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AttentionCard extends StatelessWidget {
  const _AttentionCard({
    required this.label,
    required this.value,
    required this.detail,
    required this.tint,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final String value;
  final String detail;
  final Color tint;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: tint, size: 28),
              const SizedBox(height: 14),
              Text(value, style: textTheme.displaySmall),
              const SizedBox(height: 4),
              Text(
                '$label $detail',
                style: textTheme.bodySmall?.copyWith(
                  color: AppPalette.ink.withValues(alpha: 0.72),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _QuickActionGrid extends StatelessWidget {
  const _QuickActionGrid({
    required this.onOpenTab,
    required this.onOpenMoreSection,
  });

  final ValueChanged<int> onOpenTab;
  final ValueChanged<String> onOpenMoreSection;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 1360
            ? 4
            : constraints.maxWidth >= 900
                ? 3
                : 2;
        final ratio = constraints.maxWidth >= 900 ? 2.15 : 1.42;
        return GridView.count(
          crossAxisCount: columns,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
          childAspectRatio: ratio,
          children: [
            _ActionTile(
              icon: Icons.add_box_rounded,
              title: 'Guest booking',
              subtitle: 'Create court slot',
              tint: AppPalette.cobalt,
              onTap: () => onOpenMoreSection('createBooking'),
            ),
            _ActionTile(
              icon: Icons.app_registration_rounded,
              title: 'Enroll player',
              subtitle: 'Package signup',
              tint: AppPalette.electric,
              onTap: () => onOpenMoreSection('createRegistration'),
            ),
            _ActionTile(
              icon: Icons.emoji_events_rounded,
              title: 'Competitions',
              subtitle: 'Weekend signups',
              tint: AppPalette.amber,
              onTap: () => onOpenTab(4),
            ),
            _ActionTile(
              icon: Icons.more_horiz_rounded,
              title: 'More portal',
              subtitle: 'Camps, guests, coaches',
              tint: AppPalette.success,
              onTap: () => onOpenTab(5),
            ),
          ],
        );
      },
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.tint,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final Color tint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final compact = constraints.maxWidth < 230;
              final iconBox = Container(
                width: compact ? 36 : 44,
                height: compact ? 36 : 44,
                decoration: BoxDecoration(
                  color: tint.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(icon, color: tint, size: compact ? 21 : 24),
              );
              final labels = Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 2),
                  Text(subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodySmall),
                ],
              );
              if (compact) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Row(children: [
                      iconBox,
                      const Spacer(),
                      Icon(Icons.arrow_forward_ios_rounded,
                          size: 13,
                          color: AppPalette.ink.withValues(alpha: 0.42))
                    ]),
                    const SizedBox(height: 8),
                    labels,
                  ],
                );
              }
              return Row(children: [
                iconBox,
                const SizedBox(width: 12),
                Expanded(child: labels),
                const SizedBox(width: 4),
                Icon(Icons.arrow_forward_ios_rounded,
                    size: 14, color: AppPalette.ink.withValues(alpha: 0.42)),
              ]);
            },
          ),
        ),
      ),
    );
  }
}

class _PulseRow extends StatelessWidget {
  const _PulseRow({
    required this.icon,
    required this.title,
    required this.value,
    required this.tint,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String value;
  final Color tint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: tint.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Icon(icon, color: tint),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 3),
                    Text(value, style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
              Icon(
                Icons.chevron_right_rounded,
                color: AppPalette.ink.withValues(alpha: 0.4),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

String _money(double value) {
  return 'JOD ${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 2)}';
}

String _compactMoney(double value) {
  return value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 2);
}

String _formatTime(DateTime value) {
  final hour = value.hour % 12 == 0 ? 12 : value.hour % 12;
  final minute = value.minute.toString().padLeft(2, '0');
  final period = value.hour < 12 ? 'AM' : 'PM';
  return '$hour:$minute $period';
}
