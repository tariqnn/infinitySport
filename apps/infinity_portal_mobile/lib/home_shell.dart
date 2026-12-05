import 'dart:async';

import 'package:flutter/material.dart';

import 'bookings_screen.dart';
import 'competitions_screen.dart';
import 'more_screen.dart';
import 'notifications.dart';
import 'portal_overview_screen.dart';
import 'portal_repository.dart';
import 'registrations_screen.dart';
import 'theme.dart';
import 'widgets.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({
    super.key,
    required this.repository,
    this.staffRole,
    this.onSignOut,
  });

  final PortalRepository repository;
  final String? staffRole;
  final Future<void> Function()? onSignOut;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> with WidgetsBindingObserver {
  static const _refreshInterval = Duration(seconds: 60);

  int _index = 0;
  int _refreshVersion = 0;
  String? _moreSection;
  String? _activeMoreSection;
  Timer? _liveRefreshTimer;
  StreamSubscription<PortalNotificationSelection>? _notificationSubscription;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _startLiveRefreshTimer();

    final pendingSelection =
        PortalNotifications.instance.consumePendingSelection();
    if (pendingSelection != null) {
      _index = pendingSelection.tabIndex;
      _moreSection = pendingSelection.moreSection ??
          (pendingSelection.tabIndex == 5 ? 'hub' : null);
      _activeMoreSection = _moreSection;
    }

    _notificationSubscription =
        PortalNotifications.instance.selections.listen((selection) {
      if (!mounted) return;
      _selectTab(selection.tabIndex, section: selection.moreSection);
      setState(() => _refreshVersion++);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _liveRefreshTimer?.cancel();
    _notificationSubscription?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _startLiveRefreshTimer();
    } else {
      _liveRefreshTimer?.cancel();
      _liveRefreshTimer = null;
    }
  }

  void _startLiveRefreshTimer() {
    if (_liveRefreshTimer != null) return;
    _liveRefreshTimer = Timer.periodic(_refreshInterval, (_) {
      if (!mounted) return;
      setState(() {
        _refreshVersion++;
      });
    });
  }

  void _selectTab(int index, {String? section}) {
    final isCompact = MediaQuery.sizeOf(context).width < 840;
    var destination = index;
    var moreSection = section ?? (index == 5 ? 'hub' : null);
    if (isCompact && section == null && (index == 2 || index == 4)) {
      destination = 5;
      moreSection = index == 2 ? 'summer' : 'competitions';
    }
    setState(() {
      _index = destination;
      _moreSection = moreSection;
      _activeMoreSection = moreSection;
    });
  }

  void _selectMoreSection(String section) {
    setState(() {
      _index = 5;
      _moreSection = section;
      _activeMoreSection = section;
    });
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      PortalOverviewScreen(
        repository: widget.repository,
        refreshVersion: _refreshVersion,
        onOpenTab: _selectTab,
        onOpenMoreSection: _selectMoreSection,
      ),
      BookingsScreen(
        repository: widget.repository,
        refreshVersion: _refreshVersion,
      ),
      SummerCampScreen(
        repository: widget.repository,
        refreshVersion: _refreshVersion,
      ),
      RegistrationsScreen(
        repository: widget.repository,
        refreshVersion: _refreshVersion,
      ),
      CompetitionsScreen(
        repository: widget.repository,
        refreshVersion: _refreshVersion,
      ),
      MoreScreen(
        repository: widget.repository,
        staffRole: widget.staffRole,
        refreshVersion: _refreshVersion,
        initialSection: _moreSection,
        onSignOut: widget.onSignOut,
        onSectionChanged: (section) {
          if (mounted) setState(() => _activeMoreSection = section);
        },
        onSectionHandled: () {
          if (mounted) {
            setState(() {
              _moreSection = null;
            });
          }
        },
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = constraints.maxWidth >= 840;
        final wideRail = constraints.maxWidth >= 1200;
        final page = SafeArea(
          bottom: useRail,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1500),
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 260),
                switchInCurve: Curves.easeOutCubic,
                switchOutCurve: Curves.easeInCubic,
                transitionBuilder: (child, animation) {
                  final offsetAnimation = Tween<Offset>(
                    begin: const Offset(0.025, 0),
                    end: Offset.zero,
                  ).animate(animation);
                  return FadeTransition(
                    opacity: animation,
                    child: SlideTransition(
                      position: offsetAnimation,
                      child: child,
                    ),
                  );
                },
                child: KeyedSubtree(
                  key: ValueKey<int>(_index),
                  child: pages[_index],
                ),
              ),
            ),
          ),
        );

        return Scaffold(
          body: PortalBackground(
            child: useRail
                ? Row(
                    children: [
                      SafeArea(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(12, 12, 6, 12),
                          child: _TabletPortalSidebar(
                            expanded: wideRail,
                            selectedTab: _index,
                            selectedMoreSection: _activeMoreSection,
                            onSelectTab: _selectTab,
                            onSelectMoreSection: _selectMoreSection,
                            onSignOut: widget.onSignOut,
                          ),
                        ),
                      ),
                      const VerticalDivider(width: 1),
                      Expanded(child: page),
                    ],
                  )
                : page,
          ),
          bottomNavigationBar: useRail
              ? null
              : SafeArea(
                  minimum: const EdgeInsets.fromLTRB(12, 0, 12, 10),
                  child: GlassCard(
                    padding: EdgeInsets.zero,
                    radius: 28,
                    blurSigma: 18,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(28),
                      child: NavigationBar(
                        selectedIndex: switch (_index) {
                          0 => 0,
                          1 => 1,
                          3 => 2,
                          _ => 3,
                        },
                        onDestinationSelected: (value) {
                          _selectTab(switch (value) {
                            0 => 0,
                            1 => 1,
                            2 => 3,
                            _ => 5,
                          });
                        },
                        destinations: const [
                          NavigationDestination(
                            icon: Icon(Icons.dashboard_outlined),
                            selectedIcon: Icon(Icons.dashboard_rounded),
                            label: 'Dashboard',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.calendar_month_outlined),
                            selectedIcon: Icon(Icons.calendar_month),
                            label: 'Bookings',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.groups_2_outlined),
                            selectedIcon: Icon(Icons.groups_2),
                            label: 'Registrations',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.more_horiz_rounded),
                            selectedIcon: Icon(Icons.more_rounded),
                            label: 'More',
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
        );
      },
    );
  }
}

typedef _PortalNavItem = ({
  String title,
  IconData icon,
  int? tab,
  String? section,
});

class _TabletPortalSidebar extends StatelessWidget {
  const _TabletPortalSidebar({
    required this.expanded,
    required this.selectedTab,
    required this.selectedMoreSection,
    required this.onSelectTab,
    required this.onSelectMoreSection,
    this.onSignOut,
  });

  final bool expanded;
  final int selectedTab;
  final String? selectedMoreSection;
  final ValueChanged<int> onSelectTab;
  final ValueChanged<String> onSelectMoreSection;
  final Future<void> Function()? onSignOut;

  static const groups = <String, List<_PortalNavItem>>{
    'Overview': [
      (
        title: 'Dashboard',
        icon: Icons.dashboard_rounded,
        tab: 0,
        section: null
      ),
      (
        title: 'Bookings',
        icon: Icons.calendar_month_rounded,
        tab: 1,
        section: null
      ),
      (
        title: 'Registrations',
        icon: Icons.groups_rounded,
        tab: 3,
        section: null
      ),
      (
        title: 'Summer Camp',
        icon: Icons.wb_sunny_rounded,
        tab: 2,
        section: null
      ),
      (
        title: '3x3 Teams',
        icon: Icons.sports_basketball_rounded,
        tab: null,
        section: 'eventTeams'
      ),
      (
        title: 'Competitions',
        icon: Icons.emoji_events_rounded,
        tab: 4,
        section: null
      ),
      (
        title: 'Guest Accounts',
        icon: Icons.person_pin_circle_rounded,
        tab: null,
        section: 'guests'
      ),
    ],
    'Operations': [
      (
        title: 'Classes',
        icon: Icons.event_note_rounded,
        tab: null,
        section: 'classes'
      ),
      (
        title: 'Shop',
        icon: Icons.storefront_rounded,
        tab: null,
        section: 'shop'
      ),
      (
        title: 'Inventory',
        icon: Icons.inventory_2_rounded,
        tab: null,
        section: 'inventory'
      ),
      (
        title: 'Staff Tasks',
        icon: Icons.task_alt_rounded,
        tab: null,
        section: 'staffTasks'
      ),
    ],
    'People': [
      (
        title: 'Members',
        icon: Icons.people_alt_rounded,
        tab: null,
        section: 'members'
      ),
      (
        title: 'Coaches',
        icon: Icons.sports_rounded,
        tab: null,
        section: 'coaches'
      ),
      (
        title: 'Team Directory',
        icon: Icons.contact_page_rounded,
        tab: null,
        section: 'directory'
      ),
      (
        title: 'Member Invoices',
        icon: Icons.receipt_long_rounded,
        tab: null,
        section: 'memberInvoices'
      ),
    ],
    'Finance': [
      (
        title: 'Financials',
        icon: Icons.account_balance_rounded,
        tab: null,
        section: 'financials'
      ),
      (
        title: 'Salaries',
        icon: Icons.payments_rounded,
        tab: null,
        section: 'salaries'
      ),
    ],
    'Workspace': [
      (
        title: 'Team Calendar',
        icon: Icons.calendar_today_rounded,
        tab: null,
        section: 'calendar'
      ),
      (
        title: 'News & Updates',
        icon: Icons.campaign_rounded,
        tab: null,
        section: 'news'
      ),
      (
        title: 'Documents',
        icon: Icons.folder_copy_rounded,
        tab: null,
        section: 'documents'
      ),
      (
        title: 'Settings',
        icon: Icons.tune_rounded,
        tab: null,
        section: 'settings'
      ),
    ],
  };

  bool _isSelected(_PortalNavItem item) {
    if (item.tab != null) return selectedTab == item.tab;
    return selectedTab == 5 && selectedMoreSection == item.section;
  }

  void _select(_PortalNavItem item) {
    if (item.tab != null) {
      onSelectTab(item.tab!);
    } else if (item.section != null) {
      onSelectMoreSection(item.section!);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final width = expanded ? 264.0 : 72.0;
    return GlassCard(
      padding: const EdgeInsets.fromLTRB(8, 14, 8, 12),
      blurSigma: 16,
      radius: 28,
      child: SizedBox(
        width: width,
        child: Column(
          children: [
            Padding(
              padding: EdgeInsets.symmetric(
                horizontal: expanded ? 8 : 0,
                vertical: 5,
              ),
              child: Row(
                mainAxisAlignment: expanded
                    ? MainAxisAlignment.start
                    : MainAxisAlignment.center,
                children: [
                  Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [scheme.primary, AppPalette.electric],
                      ),
                      borderRadius: BorderRadius.circular(17),
                    ),
                    alignment: Alignment.center,
                    padding: const EdgeInsets.all(7),
                    child: Image.asset(
                      'assets/branding/infinity-logo.png',
                      fit: BoxFit.contain,
                      color: Colors.white,
                    ),
                  ),
                  if (expanded) ...[
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Text(
                        'Infinity Portal',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 10),
            Expanded(
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  for (final entry in groups.entries) ...[
                    if (expanded)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(12, 18, 8, 7),
                        child: Text(
                          entry.key.toUpperCase(),
                          style:
                              Theme.of(context).textTheme.labelSmall?.copyWith(
                                    letterSpacing: 0.8,
                                    color: AppPalette.secondaryInk
                                        .withValues(alpha: 0.8),
                                    fontWeight: FontWeight.w800,
                                  ),
                        ),
                      ),
                    for (final item in entry.value)
                      _TabletNavButton(
                        item: item,
                        expanded: expanded,
                        selected: _isSelected(item),
                        onPressed: () => _select(item),
                      ),
                  ],
                  if (expanded) ...[
                    const SizedBox(height: 12),
                    _TabletNavButton(
                      item: (
                        title: 'All tools',
                        icon: Icons.more_horiz_rounded,
                        tab: 5,
                        section: 'hub',
                      ),
                      expanded: expanded,
                      selected: selectedTab == 5 &&
                          (selectedMoreSection == null ||
                              selectedMoreSection == 'hub'),
                      onPressed: () => onSelectMoreSection('hub'),
                    ),
                  ],
                ],
              ),
            ),
            if (onSignOut != null)
              _TabletNavButton(
                item: (
                  title: 'Sign out',
                  icon: Icons.logout_rounded,
                  tab: null,
                  section: null,
                ),
                expanded: expanded,
                selected: false,
                onPressed: () => unawaited(onSignOut!()),
              ),
          ],
        ),
      ),
    );
  }
}

class _TabletNavButton extends StatelessWidget {
  const _TabletNavButton({
    required this.item,
    required this.expanded,
    required this.selected,
    required this.onPressed,
  });

  final _PortalNavItem item;
  final bool expanded;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final foreground = selected ? scheme.primary : AppPalette.ink;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Tooltip(
        message: item.title,
        child: Semantics(
          button: true,
          selected: selected,
          label: item.title,
          child: Material(
            color: selected
                ? scheme.primary.withValues(alpha: 0.12)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(16),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: onPressed,
              child: SizedBox(
                height: 48,
                child: Row(
                  mainAxisAlignment: expanded
                      ? MainAxisAlignment.start
                      : MainAxisAlignment.center,
                  children: [
                    if (expanded) const SizedBox(width: 12),
                    Icon(item.icon, size: 21, color: foreground),
                    if (expanded) ...[
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          item.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: foreground,
                            fontSize: 13,
                            fontWeight:
                                selected ? FontWeight.w800 : FontWeight.w600,
                          ),
                        ),
                      ),
                      if (selected)
                        Container(
                          width: 4,
                          height: 24,
                          margin: const EdgeInsets.only(right: 5),
                          decoration: BoxDecoration(
                            color: scheme.primary,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
