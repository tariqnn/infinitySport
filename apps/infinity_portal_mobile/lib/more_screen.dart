import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import 'create_booking_screen.dart';
import 'create_registration_screen.dart';
import 'calendar_screen.dart';
import 'competitions_screen.dart';
import 'financials_screen.dart';
import 'member_invoices_screen.dart';
import 'models.dart';
import 'operations_screens.dart';
import 'portal_repository.dart';
import 'salaries_screen.dart';
import 'settings_screen.dart';
import 'news_screen.dart';
import 'documents_screen.dart';
import 'directory_screen.dart';
import 'theme.dart';
import 'widgets.dart';

class MoreScreen extends StatefulWidget {
  const MoreScreen({
    super.key,
    required this.repository,
    this.staffRole,
    required this.initialSection,
    required this.onSectionHandled,
    required this.onSectionChanged,
    this.refreshVersion = 0,
    this.onSignOut,
  });

  final PortalRepository repository;
  final String? staffRole;
  final String? initialSection;
  final VoidCallback onSectionHandled;
  final ValueChanged<String> onSectionChanged;
  final int refreshVersion;
  final Future<void> Function()? onSignOut;

  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  String _section = 'hub';

  @override
  void initState() {
    super.initState();
    _consumeInitialSection();
  }

  @override
  void didUpdateWidget(covariant MoreScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialSection != widget.initialSection) {
      _consumeInitialSection();
    }
  }

  void _consumeInitialSection() {
    final incoming = widget.initialSection;
    if (incoming == null || incoming.isEmpty) return;
    _section = incoming;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      widget.onSectionChanged(incoming);
      widget.onSectionHandled();
    });
  }

  void _open(String section) {
    setState(() {
      _section = section;
    });
    widget.onSectionChanged(section);
  }

  @override
  Widget build(BuildContext context) {
    final child = switch (_section) {
      'dashboard' => DashboardScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'summer' => SummerCampScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'competitions' => _NestedScreen(
          title: 'Competitions',
          onBack: () => _open('hub'),
          child: CompetitionsScreen(
            repository: widget.repository,
            refreshVersion: widget.refreshVersion,
          ),
        ),
      'eventTeams' => EventTeamsScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'classes' => ClassesScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'members' => MembersScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'staffTasks' => StaffTasksScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'shop' => ShopScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'inventory' => InventoryScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'financials' => FinancialsScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'salaries' => widget.staffRole == 'admin' || widget.staffRole == 'staff'
          ? SalariesScreen(
              repository: widget.repository,
              refreshVersion: widget.refreshVersion,
              onBack: () => _open('hub'),
            )
          : _RestrictedSection(onBack: () => _open('hub')),
      'settings' => widget.staffRole == 'admin' || widget.staffRole == 'staff'
          ? SettingsScreen(
              repository: widget.repository,
              refreshVersion: widget.refreshVersion,
              onBack: () => _open('hub'),
            )
          : _RestrictedSection(onBack: () => _open('hub')),
      'calendar' => widget.staffRole == 'admin' || widget.staffRole == 'staff'
          ? CalendarScreen(
              repository: widget.repository,
              refreshVersion: widget.refreshVersion,
              onBack: () => _open('hub'),
            )
          : _RestrictedSection(onBack: () => _open('hub')),
      'news' => widget.staffRole == 'admin' || widget.staffRole == 'staff'
          ? NewsScreen(
              repository: widget.repository,
              refreshVersion: widget.refreshVersion,
              onBack: () => _open('hub'))
          : _RestrictedSection(onBack: () => _open('hub')),
      'documents' => widget.staffRole == 'admin' || widget.staffRole == 'staff'
          ? DocumentsScreen(
              repository: widget.repository,
              staffRole: widget.staffRole!,
              refreshVersion: widget.refreshVersion,
              onBack: () => _open('hub'))
          : _RestrictedSection(onBack: () => _open('hub')),
      'directory' => widget.staffRole == 'admin' || widget.staffRole == 'staff'
          ? DirectoryScreen(
              repository: widget.repository,
              refreshVersion: widget.refreshVersion,
              onBack: () => _open('hub'))
          : _RestrictedSection(onBack: () => _open('hub')),
      'guests' => _GuestAccountsScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'memberInvoices' => MemberInvoicesScreen(
          repository: widget.repository,
          onBack: () => _open('hub'),
        ),
      'coaches' => _CoachesScreen(
          repository: widget.repository,
          refreshVersion: widget.refreshVersion,
          onBack: () => _open('hub'),
        ),
      'createBooking' => _NestedScreen(
          title: 'Guest Booking',
          onBack: () => _open('hub'),
          child: CreateBookingScreen(repository: widget.repository),
        ),
      'createRegistration' => _NestedScreen(
          title: 'Enroll Player',
          onBack: () => _open('hub'),
          child: CreateRegistrationScreen(repository: widget.repository),
        ),
      _ => _MoreHub(
          onOpen: _open,
          onSignOut: widget.onSignOut,
          showSalaries:
              widget.staffRole == 'admin' || widget.staffRole == 'staff',
          showSettings:
              widget.staffRole == 'admin' || widget.staffRole == 'staff',
          showNews: widget.staffRole == 'admin' || widget.staffRole == 'staff',
          showDocuments:
              widget.staffRole == 'admin' || widget.staffRole == 'staff',
          showDirectory:
              widget.staffRole == 'admin' || widget.staffRole == 'staff',
        ),
    };

    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 240),
      switchInCurve: Curves.easeOutCubic,
      switchOutCurve: Curves.easeInCubic,
      child: KeyedSubtree(
        key: ValueKey<String>(_section),
        child: child,
      ),
    );
  }
}

class _MoreHub extends StatelessWidget {
  const _MoreHub({
    required this.onOpen,
    required this.showSalaries,
    required this.showSettings,
    required this.showNews,
    required this.showDocuments,
    required this.showDirectory,
    this.onSignOut,
  });

  final ValueChanged<String> onOpen;
  final bool showSalaries;
  final bool showSettings;
  final bool showNews;
  final bool showDocuments;
  final bool showDirectory;
  final Future<void> Function()? onSignOut;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        final columns = width >= 1180
            ? 3
            : width >= 760
                ? 2
                : 1;
        const gap = 12.0;
        final available = (width - 40).clamp(280.0, 1440.0);
        final tileWidth = (available - gap * (columns - 1)) / columns;

        Widget section(String title, List<Widget> tiles) => Padding(
              padding: const EdgeInsets.only(top: 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _HubSectionLabel(title),
                  Wrap(
                    spacing: gap,
                    runSpacing: gap,
                    children: [
                      for (final tile in tiles)
                        SizedBox(
                          width: tiles.length == 1 ? available : tileWidth,
                          child: tile,
                        ),
                    ],
                  ),
                ],
              ),
            );

        return ListView(
          padding:
              EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
          children: [
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1100),
              child: GlassCard(
                padding: const EdgeInsets.fromLTRB(22, 24, 22, 22),
                blurSigma: 18,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text('More Portal',
                              style: Theme.of(context).textTheme.displaySmall),
                        ),
                        if (onSignOut != null)
                          IconButton.filledTonal(
                            tooltip: 'Sign out',
                            onPressed: () => unawaited(onSignOut!()),
                            icon: const Icon(Icons.logout_rounded),
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'Portal operations and quick actions, all in one place.',
                      style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                            color: AppPalette.ink.withValues(alpha: 0.74),
                          ),
                    ),
                  ],
                ),
              ),
            ),
            section('Overview', [
              _HubTile(
                icon: Icons.dashboard_rounded,
                title: 'Dashboard',
                subtitle: 'Members, coaches, classes, bookings, and open work.',
                tint: AppPalette.cobalt,
                onTap: () => onOpen('dashboard'),
              ),
            ]),
            section('Programs', [
              _HubTile(
                icon: Icons.wb_sunny_rounded,
                title: 'Summer Camp',
                subtitle: 'Camp enrollment and payment totals.',
                tint: AppPalette.amber,
                onTap: () => onOpen('summer'),
              ),
              _HubTile(
                icon: Icons.emoji_events_rounded,
                title: 'Competitions',
                subtitle: 'Competition entries, payments, and player details.',
                tint: AppPalette.cobalt,
                onTap: () => onOpen('competitions'),
              ),
              _HubTile(
                icon: Icons.event_note_rounded,
                title: 'Classes',
                subtitle: 'Schedule, coaches, capacity, and rosters.',
                tint: AppPalette.electric,
                onTap: () => onOpen('classes'),
              ),
              _HubTile(
                icon: Icons.groups_2_rounded,
                title: '3x3 Teams',
                subtitle: 'Tournament team rosters grouped by event.',
                tint: AppPalette.cobalt,
                onTap: () => onOpen('eventTeams'),
              ),
            ]),
            section('Community', [
              _HubTile(
                icon: Icons.groups_rounded,
                title: 'Members',
                subtitle:
                    'Search company members and check their active status.',
                tint: AppPalette.cobalt,
                onTap: () => onOpen('members'),
              ),
              _HubTile(
                icon: Icons.person_pin_circle_rounded,
                title: 'Guest Accounts',
                subtitle: 'Points, bookings, and linked players.',
                tint: AppPalette.success,
                onTap: () => onOpen('guests'),
              ),
              _HubTile(
                icon: Icons.receipt_long_rounded,
                title: 'Member Invoices',
                subtitle: 'Find receipts by registration email.',
                tint: AppPalette.success,
                onTap: () => onOpen('memberInvoices'),
              ),
              _HubTile(
                icon: Icons.sports_rounded,
                title: 'Coaches',
                subtitle: 'Coach profiles available from the portal.',
                tint: AppPalette.sky,
                onTap: () => onOpen('coaches'),
              ),
            ]),
            section('Operations', [
              _HubTile(
                icon: Icons.checklist_rounded,
                title: 'Staff Tasks',
                subtitle: 'Create and track staff assignments.',
                tint: AppPalette.cobalt,
                onTap: () => onOpen('staffTasks'),
              ),
              _HubTile(
                icon: Icons.storefront_rounded,
                title: 'Shop',
                subtitle: 'Reward point shop catalog.',
                tint: AppPalette.amber,
                onTap: () => onOpen('shop'),
              ),
              _HubTile(
                icon: Icons.inventory_2_rounded,
                title: 'Inventory',
                subtitle: 'Equipment and supply stock.',
                tint: AppPalette.forest,
                onTap: () => onOpen('inventory'),
              ),
              _HubTile(
                icon: Icons.account_balance_rounded,
                title: 'Financials',
                subtitle: 'Budgets, invoices, cash flow, and cash control.',
                tint: AppPalette.electric,
                onTap: () => onOpen('financials'),
              ),
              if (showSalaries)
                _HubTile(
                  icon: Icons.payments_rounded,
                  title: 'Salaries',
                  subtitle: 'Payroll entries, status, and payroll preview.',
                  tint: AppPalette.forest,
                  onTap: () => onOpen('salaries'),
                ),
              if (showSettings)
                _HubTile(
                  icon: Icons.tune_rounded,
                  title: 'Settings',
                  subtitle: 'Timezone, booking window, and notifications.',
                  tint: AppPalette.electric,
                  onTap: () => onOpen('settings'),
                ),
              if (showSettings)
                _HubTile(
                  icon: Icons.calendar_month_rounded,
                  title: 'Team Calendar',
                  subtitle: 'Company events and activities.',
                  tint: AppPalette.cobalt,
                  onTap: () => onOpen('calendar'),
                ),
              if (showNews)
                _HubTile(
                  icon: Icons.campaign_outlined,
                  title: 'News & Announcements',
                  subtitle: 'Publish shared updates.',
                  tint: AppPalette.cobalt,
                  onTap: () => onOpen('news'),
                ),
              if (showDocuments)
                _HubTile(
                    icon: Icons.folder_open_rounded,
                    title: 'Documents',
                    subtitle: 'Browse shared company files.',
                    tint: AppPalette.electric,
                    onTap: () => onOpen('documents')),
              if (showDirectory)
                _HubTile(
                  icon: Icons.groups_2_rounded,
                  title: 'Team Directory',
                  subtitle: 'Find and contact colleagues.',
                  tint: AppPalette.forest,
                  onTap: () => onOpen('directory'),
                ),
            ]),
            section('Quick Actions', [
              _HubTile(
                icon: Icons.add_box_rounded,
                title: 'Create Guest Booking',
                subtitle: 'Use live court availability.',
                tint: AppPalette.cobalt,
                onTap: () => onOpen('createBooking'),
              ),
              _HubTile(
                icon: Icons.app_registration_rounded,
                title: 'Create Registration',
                subtitle: 'Enroll a player in an active package.',
                tint: AppPalette.electric,
                onTap: () => onOpen('createRegistration'),
              ),
            ]),
          ],
        );
      },
    );
  }
}

class _HubSectionLabel extends StatelessWidget {
  const _HubSectionLabel(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 0, 4, 10),
      child: Text(
        label.toUpperCase(),
        style: Theme.of(context).textTheme.bodySmall?.copyWith(
              letterSpacing: 0.6,
              color: AppPalette.ink.withValues(alpha: 0.55),
            ),
      ),
    );
  }
}

class _RestrictedSection extends StatelessWidget {
  const _RestrictedSection({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.lock_outline_rounded, size: 36),
              const SizedBox(height: 12),
              Text('Payroll is available to administrators and staff.',
                  style: Theme.of(context).textTheme.titleMedium,
                  textAlign: TextAlign.center),
              const SizedBox(height: 16),
              OutlinedButton(onPressed: onBack, child: const Text('Back')),
            ],
          ),
        ),
      );
}

class _NestedScreen extends StatelessWidget {
  const _NestedScreen({
    required this.title,
    required this.onBack,
    required this.child,
  });

  final String title;
  final VoidCallback onBack;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        child,
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: Align(
              alignment: Alignment.topLeft,
              child: IconButton.filledTonal(
                onPressed: onBack,
                tooltip: 'Back to More',
                icon: const Icon(Icons.arrow_back_rounded),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class SummerCampScreen extends StatefulWidget {
  const SummerCampScreen({
    super.key,
    required this.repository,
    this.refreshVersion = 0,
    this.onBack,
  });

  final PortalRepository repository;
  final int refreshVersion;
  final VoidCallback? onBack;

  @override
  State<SummerCampScreen> createState() => _SummerCampScreenState();
}

class _SummerCampScreenState extends State<SummerCampScreen> {
  final TextEditingController _searchController = TextEditingController();
  Timer? _debounce;
  List<PackageRegistrationRow> _rows = const [];
  bool _loading = true;
  String? _error;
  String _campFilter = 'ALL';

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_handleSearch);
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant SummerCampScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.removeListener(_handleSearch);
    _searchController.dispose();
    super.dispose();
  }

  void _handleSearch() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 260), () {
      unawaited(_load());
    });
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository.fetchSummerCampRegistrations(
        search: _searchController.text,
      );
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

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final rows = _filteredRows;
    final collected = rows.fold<double>(0, (sum, row) => sum + row.collected);
    final expected =
        rows.fold<double>(0, (sum, row) => sum + row.finalPriceJod);
    final paid = rows.where((row) => row.isPaid).length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Summer Camp',
            subtitle:
                'Basketball, Volleyball, and Warriors Assistant Coach camp registrations.',
            icon: Icons.wb_sunny_rounded,
            tint: AppPalette.amber,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          TextField(
            controller: _searchController,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded),
              hintText: 'Search camper, phone, or camp',
              suffixIcon: _searchController.text.isEmpty
                  ? null
                  : IconButton(
                      onPressed: _searchController.clear,
                      icon: const Icon(Icons.close_rounded),
                    ),
            ),
          ),
          const SizedBox(height: 18),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final camp in const ['ALL', ...summerCampPackageNames])
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ChoiceChip(
                      label: Text(_summerCampFilterLabel(camp)),
                      selected: _campFilter == camp,
                      onSelected: (_) {
                        setState(() {
                          _campFilter = camp;
                        });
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
                    label: 'Campers',
                    value: '${rows.length}',
                    icon: Icons.groups_rounded,
                    tint: AppPalette.amber,
                    subtle: '$paid paid',
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 168,
                  child: MetricCard(
                    label: 'Collected',
                    value: _money(collected),
                    icon: Icons.wallet_rounded,
                    tint: AppPalette.success,
                    subtle: 'Summer camp payments',
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 168,
                  child: MetricCard(
                    label: 'Remaining',
                    value: _money((expected - collected).clamp(0, 999999)),
                    icon: Icons.pending_actions_rounded,
                    tint: AppPalette.electric,
                    subtle: 'Expected ${_money(expected)}',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading summer camp...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load summer camp',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (rows.isEmpty)
            const EmptyStateView(
              title: 'No summer camp registrations',
              message: 'Try another camp category or search term.',
              icon: Icons.wb_sunny_outlined,
            )
          else
            for (final row in rows) ...[
              _SummerCampCard(row: row),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }

  List<PackageRegistrationRow> get _filteredRows {
    if (_campFilter == 'ALL') return _rows;
    return _rows
        .where((row) =>
            row.packageName.trim().toLowerCase() ==
            _campFilter.trim().toLowerCase())
        .toList(growable: false);
  }
}

class _GuestAccountsScreen extends StatefulWidget {
  const _GuestAccountsScreen({
    required this.repository,
    required this.onBack,
    required this.refreshVersion,
  });

  final PortalRepository repository;
  final VoidCallback onBack;
  final int refreshVersion;

  @override
  State<_GuestAccountsScreen> createState() => _GuestAccountsScreenState();
}

class _GuestAccountsScreenState extends State<_GuestAccountsScreen> {
  final TextEditingController _searchController = TextEditingController();
  Timer? _debounce;
  List<GuestAccountRow> _rows = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_handleSearch);
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant _GuestAccountsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.refreshVersion != widget.refreshVersion) {
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.removeListener(_handleSearch);
    _searchController.dispose();
    super.dispose();
  }

  void _handleSearch() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 260), () {
      unawaited(_load());
    });
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository.fetchGuestAccounts(
        search: _searchController.text,
      );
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

  Future<void> _email(GuestAccountRow row) async {
    if (row.email.trim().isEmpty) return;
    try {
      await HapticFeedback.selectionClick();
      await launchUrl(Uri(scheme: 'mailto', path: row.email));
    } catch (_) {}
  }

  Future<void> _adjustPoints(GuestAccountRow row) async {
    final pointsController = TextEditingController();
    final reasonController = TextEditingController();
    var saving = false;
    String? errorText;
    List<GuestPointAdjustmentRow> history = const [];
    try {
      history = await widget.repository.fetchGuestPointAdjustments(row.email);
    } catch (error) {
      errorText = error.toString().replaceFirst('Exception: ', '');
    }
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text('Adjust ${row.displayName} points'),
          content: SizedBox(
            width: 480,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Current balance: ${row.totalPoints} points'),
                  const SizedBox(height: 14),
                  TextField(
                    controller: pointsController,
                    keyboardType:
                        const TextInputType.numberWithOptions(signed: true),
                    decoration: const InputDecoration(
                      labelText: 'Points change',
                      hintText: 'Example: 10 or -5',
                      helperText: 'Use a negative number to remove points.',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: reasonController,
                    minLines: 2,
                    maxLines: 3,
                    maxLength: 500,
                    decoration: const InputDecoration(
                      labelText: 'Reason',
                      hintText: 'Required for the adjustment history',
                    ),
                  ),
                  if (errorText != null) ...[
                    const SizedBox(height: 8),
                    Text(errorText!,
                        style: TextStyle(
                            color: Theme.of(context).colorScheme.error)),
                  ],
                  const SizedBox(height: 8),
                  Text('Recent adjustments',
                      style: Theme.of(context).textTheme.titleSmall),
                  const SizedBox(height: 6),
                  if (history.isEmpty)
                    Text('No manual adjustments recorded.',
                        style: Theme.of(context).textTheme.bodySmall)
                  else
                    for (final item in history.take(5))
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                            '${item.change > 0 ? '+' : ''}${item.change} points · ${item.reason}'),
                        subtitle: Text(item.createdAt ?? 'Date unavailable'),
                      ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: saving ? null : () => Navigator.pop(dialogContext),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: saving
                  ? null
                  : () async {
                      final points = int.tryParse(pointsController.text.trim());
                      final reason = reasonController.text.trim();
                      if (points == null || points == 0 || reason.isEmpty) {
                        setDialogState(() => errorText =
                            'Enter a non-zero whole number and a reason.');
                        return;
                      }
                      setDialogState(() {
                        saving = true;
                        errorText = null;
                      });
                      try {
                        await widget.repository.adjustGuestPoints(
                          guest: row,
                          points: points,
                          reason: reason,
                          requestId: DateTime.now()
                              .microsecondsSinceEpoch
                              .toRadixString(36),
                        );
                        if (dialogContext.mounted) Navigator.pop(dialogContext);
                        await _load();
                      } catch (error) {
                        setDialogState(() {
                          saving = false;
                          errorText =
                              error.toString().replaceFirst('Exception: ', '');
                        });
                      }
                    },
              child: Text(saving ? 'Saving…' : 'Save adjustment'),
            ),
          ],
        ),
      ),
    );
    pointsController.dispose();
    reasonController.dispose();
  }

  Future<void> _deleteGuest(GuestAccountRow row) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete guest account?'),
        content: Text(
            'This removes ${row.email} from guest access. Linked player records are retained.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel')),
          FilledButton.tonal(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Delete account')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await widget.repository.deleteGuestAccount(row);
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
    final bottomSpacing = portalBottomSpacing(context);
    final totalPoints = _rows.fold<int>(0, (sum, row) => sum + row.totalPoints);
    final rewardPoints =
        _rows.fold<int>(0, (sum, row) => sum + row.rewardPoints);
    final linked = _rows.where((row) => row.linkedPlayersCount > 0).length;

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Guest Accounts',
            subtitle:
                'Firebase guestAccess points, linked players, and booking rewards.',
            icon: Icons.person_pin_circle_rounded,
            tint: AppPalette.success,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          TextField(
            controller: _searchController,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded),
              hintText: 'Search guest name or email',
              suffixIcon: _searchController.text.isEmpty
                  ? null
                  : IconButton(
                      onPressed: _searchController.clear,
                      icon: const Icon(Icons.close_rounded),
                    ),
            ),
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: MetricCard(
                  label: 'Guests',
                  value: '${_rows.length}',
                  icon: Icons.group_rounded,
                  tint: AppPalette.success,
                  subtle: '$linked linked to players',
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: MetricCard(
                  label: 'Points',
                  value: '$totalPoints',
                  icon: Icons.wallet_giftcard_rounded,
                  tint: AppPalette.amber,
                  subtle: '$rewardPoints booking rewards',
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          if (_loading && _rows.isEmpty)
            const LoadingBlock(label: 'Loading guest accounts...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load guests',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_rows.isEmpty)
            const EmptyStateView(
              title: 'No guest accounts',
              message: 'Guest accounts are read from Firebase guestAccess.',
              icon: Icons.person_pin_circle_outlined,
            )
          else
            for (final row in _rows) ...[
              _GuestCard(
                row: row,
                onEmail: () => unawaited(_email(row)),
                onAdjust: () => unawaited(_adjustPoints(row)),
                onDelete: () => unawaited(_deleteGuest(row)),
              ),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _CoachesScreen extends StatefulWidget {
  const _CoachesScreen({
    required this.repository,
    required this.onBack,
    required this.refreshVersion,
  });

  final PortalRepository repository;
  final VoidCallback onBack;
  final int refreshVersion;

  @override
  State<_CoachesScreen> createState() => _CoachesScreenState();
}

class _CoachesScreenState extends State<_CoachesScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<LandingCoachRow> _rows = const [];
  bool _loading = true;
  String? _error;
  String _visibilityFilter = 'all';

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant _CoachesScreen oldWidget) {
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
      final rows = await widget.repository.fetchLandingCoaches();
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

  List<LandingCoachRow> get _filteredRows {
    final query = _searchController.text.trim().toLowerCase();
    return _rows.where((row) {
      final matchesSearch = query.isEmpty ||
          '${row.name} ${row.sport} ${row.description} ${row.quote ?? ''}'
              .toLowerCase()
              .contains(query);
      final matchesVisibility = _visibilityFilter == 'all' ||
          (_visibilityFilter == 'visible' && row.isActive) ||
          (_visibilityFilter == 'hidden' && !row.isActive);
      return matchesSearch && matchesVisibility;
    }).toList(growable: false);
  }

  @override
  Widget build(BuildContext context) {
    final bottomSpacing = portalBottomSpacing(context);
    final visible = _rows.where((row) => row.isActive).length;
    final filteredRows = _filteredRows;
    final achievements =
        _rows.fold<int>(0, (sum, row) => sum + row.achievements.length);

    return RefreshIndicator.adaptive(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(20, 18, 20, bottomSpacing),
        children: [
          SectionHeader(
            title: 'Coaches',
            subtitle:
                'Landing profiles, visibility, bios, achievements, and display order.',
            icon: Icons.sports_rounded,
            tint: AppPalette.sky,
            onBack: widget.onBack,
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: MetricCard(
                  label: 'Visible',
                  value: '$visible',
                  icon: Icons.visibility_rounded,
                  tint: AppPalette.sky,
                  subtle: '${_rows.length} total coaches',
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: MetricCard(
                  label: 'Achievements',
                  value: '$achievements',
                  icon: Icons.workspace_premium_rounded,
                  tint: AppPalette.amber,
                  subtle: 'Landing profile highlights',
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          GlassCard(
            padding: const EdgeInsets.all(14),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final searchWidth = constraints.maxWidth >= 720
                    ? constraints.maxWidth - 232
                    : constraints.maxWidth;
                return Wrap(
                  spacing: 12,
                  runSpacing: 12,
                  children: [
                    SizedBox(
                      width: searchWidth,
                      child: TextField(
                        controller: _searchController,
                        onChanged: (_) => setState(() {}),
                        decoration: const InputDecoration(
                          prefixIcon: Icon(Icons.search_rounded),
                          labelText:
                              'Search name, sport, description, or quote',
                          isDense: true,
                        ),
                      ),
                    ),
                    SizedBox(
                      width: 220,
                      child: DropdownButtonFormField<String>(
                        initialValue: _visibilityFilter,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Visibility',
                          isDense: true,
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'all',
                            child: Text('All visibility'),
                          ),
                          DropdownMenuItem(
                            value: 'visible',
                            child: Text('Visible'),
                          ),
                          DropdownMenuItem(
                            value: 'hidden',
                            child: Text('Hidden'),
                          ),
                        ],
                        onChanged: (value) {
                          if (value != null) {
                            setState(() => _visibilityFilter = value);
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
            const LoadingBlock(label: 'Loading coaches...')
          else if (_error != null && _rows.isEmpty)
            EmptyStateView(
              title: 'Could not load coaches',
              message: _error!,
              icon: Icons.cloud_off_rounded,
              actionLabel: 'Retry',
              onAction: () => unawaited(_load()),
            )
          else if (_rows.isEmpty)
            const EmptyStateView(
              title: 'No coaches found',
              message: 'Coach records will appear after portal sync.',
              icon: Icons.sports_outlined,
            )
          else if (filteredRows.isEmpty)
            const EmptyStateView(
              title: 'No coaches match',
              message: 'Try another search or visibility filter.',
              icon: Icons.search_off_rounded,
            )
          else
            for (final row in filteredRows) ...[
              _CoachCard(row: row),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _HubTile extends StatelessWidget {
  const _HubTile({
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
          padding: const EdgeInsets.all(18),
          child: Row(
            children: [
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  color: tint.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Icon(icon, color: tint, size: 28),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 5),
                    Text(
                      subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: AppPalette.ink.withValues(alpha: 0.68),
                          ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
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

class _SummerCampCard extends StatelessWidget {
  const _SummerCampCard({required this.row});

  final PackageRegistrationRow row;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            row.customerName,
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 6),
          Text(
            row.packageName,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: AppPalette.ink.withValues(alpha: 0.7),
                ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              StatusBadge(
                label: row.isPaid
                    ? 'Paid'
                    : row.collected > 0
                        ? 'Partial'
                        : 'Unpaid',
                color: row.isPaid
                    ? AppPalette.success
                    : row.collected > 0
                        ? AppPalette.warning
                        : AppPalette.electric,
              ),
              StatusBadge(label: row.customerPhone, color: AppPalette.cobalt),
              StatusBadge(
                label: _money(row.finalPriceJod),
                color: AppPalette.amber,
              ),
            ],
          ),
          const SizedBox(height: 12),
          DetailLine(label: 'Collected', value: _money(row.collected)),
          DetailLine(label: 'Registered', value: _date(row.createdAt)),
          if ((row.planLabel ?? '').trim().isNotEmpty)
            DetailLine(label: 'Plan', value: row.planLabel!),
        ],
      ),
    );
  }
}

class _GuestCard extends StatelessWidget {
  const _GuestCard({
    required this.row,
    required this.onEmail,
    required this.onAdjust,
    required this.onDelete,
  });

  final GuestAccountRow row;
  final VoidCallback onEmail;
  final VoidCallback onAdjust;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        onTap: row.email.isEmpty ? null : onEmail,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          row.displayName,
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          row.email.isEmpty ? 'No email set' : row.email,
                          style: Theme.of(context)
                              .textTheme
                              .bodySmall
                              ?.copyWith(
                                color: AppPalette.ink.withValues(alpha: 0.68),
                              ),
                        ),
                      ],
                    ),
                  ),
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
                    label: '${row.totalPoints} points',
                    color: AppPalette.success,
                  ),
                  StatusBadge(
                    label: '${row.rewardPoints} rewards',
                    color: AppPalette.amber,
                  ),
                  StatusBadge(
                    label: row.linkedPlayersCount > 0
                        ? '${row.linkedPlayersCount} player(s)'
                        : 'Guest only',
                    color: AppPalette.cobalt,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              DetailLine(
                label: 'Bookings',
                value: '${row.bookingsCount}',
              ),
              DetailLine(
                label: 'Last booking',
                value: row.lastBookingAt == null
                    ? 'Not recorded'
                    : _date(row.lastBookingAt!),
              ),
              DetailLine(
                label: 'Last court',
                value: row.lastCourt ?? 'Not recorded',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: onAdjust,
                    icon: const Icon(Icons.tune_rounded),
                    label: const Text('Adjust points'),
                  ),
                  TextButton.icon(
                    onPressed: onDelete,
                    icon: const Icon(Icons.delete_outline_rounded),
                    label: const Text('Delete guest'),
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

class _CoachCard extends StatelessWidget {
  const _CoachCard({required this.row});

  final LandingCoachRow row;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(row.name,
                        style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 4),
                    Text(
                      row.sport,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            color: AppPalette.ink.withValues(alpha: 0.7),
                          ),
                    ),
                  ],
                ),
              ),
              StatusBadge(
                label: row.isActive ? 'Visible' : 'Hidden',
                color: row.isActive ? AppPalette.success : AppPalette.ink,
              ),
            ],
          ),
          if (row.description.trim().isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(
              row.description,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          ],
          if ((row.quote ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 14),
            Text(
              row.quote!,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    fontStyle: FontStyle.italic,
                    color: AppPalette.electric,
                  ),
            ),
          ],
          if (row.achievements.isNotEmpty) ...[
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final achievement in row.achievements.take(3))
                  StatusBadge(label: achievement, color: AppPalette.amber),
              ],
            ),
          ],
          const SizedBox(height: 12),
          StatusBadge(
            label: 'Display order ${row.order}',
            color: AppPalette.cobalt,
          ),
        ],
      ),
    );
  }
}

String _money(double value) {
  return 'JOD ${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 2)}';
}

String _summerCampFilterLabel(String value) {
  switch (value) {
    case 'ALL':
      return 'All camps';
    case 'Warriors Assistant Coach 1-Week Summer Camp':
      return 'Warriors Coach';
    case 'Basketball Summer Camp':
      return 'Basketball';
    case 'Volleyball Summer Camp':
      return 'Volleyball';
    default:
      return value;
  }
}

String _date(String value) {
  final date = DateTime.tryParse(value)?.toLocal();
  if (date == null) return value.isEmpty ? 'Not recorded' : value;
  return '${date.day}/${date.month}/${date.year}';
}
