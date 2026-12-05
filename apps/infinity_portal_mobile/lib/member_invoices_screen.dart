import 'dart:async';

import 'package:flutter/material.dart';

import 'models.dart';
import 'portal_repository.dart';
import 'theme.dart';
import 'widgets.dart';

class MemberInvoicesScreen extends StatefulWidget {
  const MemberInvoicesScreen({
    super.key,
    required this.repository,
    required this.onBack,
  });

  final PortalRepository repository;
  final VoidCallback onBack;

  @override
  State<MemberInvoicesScreen> createState() => _MemberInvoicesScreenState();
}

class _MemberInvoicesScreenState extends State<MemberInvoicesScreen> {
  final _emailController = TextEditingController();
  List<MemberInvoiceRow> _invoices = const [];
  bool _loaded = false;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final email = _emailController.text.trim();
    if (email.isEmpty) {
      setState(() => _error = 'Enter the registration email.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final invoices = await widget.repository.fetchMemberInvoices(email);
      if (!mounted) return;
      setState(() {
        _invoices = invoices;
        _loaded = true;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _showInvoice(MemberInvoiceRow invoice) async {
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: GlassCard(
            blurSigma: 18,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(invoice.invoiceNumber,
                    style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 12),
                DetailLine(label: 'Student', value: invoice.studentName ?? '—'),
                DetailLine(label: 'Program', value: invoice.packageName ?? '—'),
                DetailLine(label: 'Date', value: _formatDate(invoice.date)),
                DetailLine(
                    label: 'Payment method',
                    value: invoice.paymentMethod ?? '—'),
                DetailLine(
                  label: 'Amount',
                  value:
                      '${invoice.amount.toStringAsFixed(2)} ${invoice.currency}',
                ),
                DetailLine(label: 'Status', value: invoice.status),
              ],
            ),
          ),
        ),
      ),
    );
  }

  String _formatDate(String value) {
    final parsed = DateTime.tryParse(value)?.toLocal();
    if (parsed == null) return value;
    return '${parsed.year}-${parsed.month.toString().padLeft(2, '0')}-${parsed.day.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: EdgeInsets.fromLTRB(20, 18, 20, portalBottomSpacing(context)),
      children: [
        SectionHeader(
          title: 'Member Invoices',
          subtitle: 'Find receipts using the email provided at registration.',
          icon: Icons.receipt_long_rounded,
          tint: AppPalette.cobalt,
          onBack: widget.onBack,
        ),
        const SizedBox(height: 16),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.search,
                onSubmitted: (_) => unawaited(_load()),
                decoration: const InputDecoration(
                  labelText: 'Registration email',
                  hintText: 'name@example.com',
                  prefixIcon: Icon(Icons.alternate_email_rounded),
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: _loading ? null : () => unawaited(_load()),
                  icon: _loading
                      ? const SizedBox.square(
                          dimension: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.search_rounded),
                  label: Text(_loading ? 'Loading invoices…' : 'Load invoices'),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!, style: const TextStyle(color: AppPalette.danger)),
              ],
            ],
          ),
        ),
        const SizedBox(height: 16),
        if (_loading && !_loaded)
          const LoadingBlock(label: 'Loading invoices…'),
        if (_loaded && !_loading && _invoices.isEmpty)
          const EmptyStateView(
            title: 'No invoices found',
            message: 'No receipts match this registration email.',
            icon: Icons.receipt_long_outlined,
          ),
        for (final invoice in _invoices) ...[
          _InvoiceCard(
            invoice: invoice,
            formattedDate: _formatDate(invoice.date),
            onTap: () => unawaited(_showInvoice(invoice)),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _InvoiceCard extends StatelessWidget {
  const _InvoiceCard({
    required this.invoice,
    required this.formattedDate,
    required this.onTap,
  });

  final MemberInvoiceRow invoice;
  final String formattedDate;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final paid = invoice.status.toLowerCase() == 'paid';
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(24),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: (paid ? AppPalette.success : AppPalette.danger)
                      .withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(15),
                ),
                child: Icon(Icons.receipt_long_rounded,
                    color: paid ? AppPalette.success : AppPalette.danger),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(invoice.invoiceNumber,
                        style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 4),
                    Text(
                      [invoice.studentName, invoice.packageName, formattedDate]
                          .whereType<String>()
                          .where((value) => value.isNotEmpty)
                          .join(' · '),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '${invoice.amount.toStringAsFixed(2)} ${invoice.currency}',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(invoice.status,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color:
                                paid ? AppPalette.success : AppPalette.danger,
                          )),
                ],
              ),
              const SizedBox(width: 6),
              const Icon(Icons.chevron_right_rounded),
            ],
          ),
        ),
      ),
    );
  }
}
