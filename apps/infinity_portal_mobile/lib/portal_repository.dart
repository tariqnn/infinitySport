import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:firebase_auth/firebase_auth.dart';

import 'models.dart';

enum FinanceResource {
  budgetCategories('budget-categories'),
  budgetEntries('budget-entries'),
  invoices('invoices'),
  cashFlow('cash-flow'),
  cashBookCategories('cash-book-categories'),
  cashBookTransactions('cash-book-transactions'),
  pettyCash('petty-cash');

  const FinanceResource(this.apiPath);

  final String apiPath;
}

abstract class PortalRepository {
  Future<String?> resolveCompanyId();

  Future<BookingOverviewResponse> fetchBookingsOverview(BookingFilters filters);

  Future<void> updateBookingCourtRates(List<BookingCourtRate> rates);

  Future<Map<String, Map<String, List<String>>>> fetchBlockedSlots(
      {String? date});

  Future<Map<String, Map<String, List<String>>>> fetchBookedSlots({
    required String startDate,
    required String endDate,
  });

  Future<void> createBooking({
    required String courtName,
    required DateTime startTime,
    required DateTime endTime,
    required String customerName,
    required String customerPhone,
    String? customerEmail,
  });

  Future<String> confirmBooking({
    required String bookingId,
    required String companyId,
  });

  Future<String> cancelBooking({
    required String bookingId,
    required String companyId,
  });

  Future<String> updateBooking({
    required String bookingId,
    required String companyId,
    required DateTime startTime,
    required DateTime endTime,
    required String facilityArea,
    required String status,
    required String customerName,
    required String customerPhone,
    String? customerEmail,
    String? notes,
  });

  Future<String> recordBookingPayment({
    required String bookingId,
    required String companyId,
    required double amount,
    required String method,
    bool confirmBooking = false,
  });

  Future<List<PackageOption>> fetchPackages();

  Future<List<PackageRegistrationRow>> fetchRegistrations(
      RegistrationFilters filters);

  Future<RegistrationTotals> fetchRegistrationTotals(
      RegistrationFilters filters);

  Future<String> recordRegistrationPayment({
    required String registrationId,
    required double amountPaid,
    required String paymentMethod,
    required String privateNote,
  });

  Future<String> markRegistrationUnpaid({
    required String registrationId,
    required String reason,
  });

  Future<String> addRegistrationSession({
    required String registrationId,
    required String reason,
  });

  Future<String> updateRegistration({
    required String registrationId,
    required JsonMap data,
  });

  Future<Map<String, Set<String>>> fetchCanceledSessionsByPackage({
    String? packageName,
    String? startDate,
    String? endDate,
  });

  Future<List<CompetitionRegistrationRow>> fetchCompetitions(
      CompetitionFilters filters);

  Future<String> updateCompetition({
    required String registrationId,
    required JsonMap data,
  });

  Future<String> deleteCompetition(String registrationId);

  Future<List<PackageRegistrationRow>> fetchSummerCampRegistrations({
    String search = '',
  });

  Future<List<GuestAccountRow>> fetchGuestAccounts({
    String search = '',
  });

  Future<List<MemberInvoiceRow>> fetchMemberInvoices(String email);

  Future<List<GuestPointAdjustmentRow>> fetchGuestPointAdjustments(
      String email);

  Future<void> adjustGuestPoints({
    required GuestAccountRow guest,
    required int points,
    required String reason,
    required String requestId,
  });

  Future<void> deleteGuestAccount(GuestAccountRow guest);

  Future<List<CoachRow>> fetchCoaches();

  Future<List<LandingCoachRow>> fetchLandingCoaches();

  Future<void> createRegistration({
    required PackageOption package,
    required String customerName,
    required String customerPhone,
    String? customerEmail,
    int? customerAge,
    DateTime? periodStartsAt,
  });

  Future<DashboardStats?> fetchDashboardStats();

  Future<List<StaffTaskRow>> fetchStaffTasks({String status = 'ALL'});

  Future<void> createStaffTask({
    required String title,
    String? description,
    String? assignedTo,
    DateTime? dueDate,
  });

  Future<String> updateStaffTaskStatus({
    required String taskId,
    required String status,
  });

  Future<void> deleteStaffTask(String taskId);

  Future<List<ClassRow>> fetchClasses();

  Future<List<JsonMap>> fetchClassMembers();
  Future<List<JsonMap>> fetchMembers();

  Future<void> saveMember({String? memberId, required JsonMap data});

  Future<void> saveClass({String? classId, required JsonMap data});

  Future<void> deleteClass(String classId);

  Future<void> enrollClassMember({
    required String classId,
    required String memberId,
  });

  Future<void> removeClassEnrollment(String enrollmentId);

  Future<List<ShopItemRow>> fetchShopItems();

  Future<String> saveShopItem({String? itemId, required JsonMap data});

  Future<String> deleteShopItem(String itemId);

  Future<String> syncShopItems();

  Future<List<InventoryItemRow>> fetchInventory({String status = 'ALL'});

  Future<String> adjustInventoryQuantity({
    required String itemId,
    required int delta,
  });

  Future<void> saveInventoryItem({String? itemId, required JsonMap data});

  Future<void> deleteInventoryItem(String itemId);

  Future<List<JsonMap>> fetchFinanceRows(
    FinanceResource resource, {
    Map<String, String> filters = const {},
  });

  Future<void> createFinanceRow(
    FinanceResource resource,
    JsonMap data,
  );

  Future<void> updateFinanceRow(
    FinanceResource resource,
    String id,
    JsonMap data,
  );

  Future<void> deleteFinanceRow(FinanceResource resource, String id);

  Future<List<JsonMap>> fetchSalaryRows();

  Future<JsonMap> saveSalaryRow(JsonMap data);

  Future<int> runSalaryPayroll({
    required String month,
    required String date,
    required String method,
    required bool includeDraft,
  });

  Future<JsonMap> fetchCompanySettings();

  Future<void> saveCompanySettings(JsonMap settings);

  Future<List<JsonMap>> fetchCalendarEvents();

  Future<JsonMap> saveCalendarEvent({String? eventId, required JsonMap data});

  Future<void> deleteCalendarEvent(String eventId);

  Future<List<JsonMap>> fetchPortalNews();

  Future<JsonMap> saveNewsItem({String? newsId, required JsonMap data});

  Future<void> setNewsPinned(String newsId, bool pinned);

  Future<void> deleteNewsItem(String newsId);

  Future<List<JsonMap>> fetchPortalDocuments();

  Future<List<JsonMap>> fetchPortalDirectory();
}

class HttpPortalRepository implements PortalRepository {
  HttpPortalRepository({
    http.Client? client,
    String? baseUrl,
  })  : _client = client ?? http.Client(),
        _baseUrl = _normalizeBaseUrl(
          baseUrl ??
              const String.fromEnvironment(
                'PORTAL_API_BASE_URL',
                defaultValue: 'http://localhost:3002',
              ),
        );

  final http.Client _client;
  final String _baseUrl;
  final String _companyId = const String.fromEnvironment(
    'PORTAL_COMPANY_ID',
    defaultValue: '',
  );
  bool get isLocalSingleUserPreview =>
      !kReleaseMode &&
      const bool.fromEnvironment('PORTAL_LOCAL_SINGLE_USER_NO_AUTH');

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (_companyId.isNotEmpty) 'x-company-id': _companyId,
      };

  Future<Map<String, String>> _salaryAuthHeaders() async {
    if (isLocalSingleUserPreview) return const {};
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) throw Exception('Sign in to manage salary records.');
    final token = await user.getIdToken();
    return {'Authorization': 'Bearer $token'};
  }

  static String _normalizeBaseUrl(String input) {
    return input.endsWith('/') ? input.substring(0, input.length - 1) : input;
  }

  Future<dynamic> _request(
    String method,
    String path, {
    Map<String, String>? queryParameters,
    Map<String, String>? extraHeaders,
    Object? body,
  }) async {
    final uri = Uri.parse('$_baseUrl$path').replace(
      queryParameters: queryParameters == null || queryParameters.isEmpty
          ? null
          : queryParameters,
    );

    http.Response response;
    try {
      switch (method) {
        case 'POST':
          response = await _client
              .post(
                uri,
                headers: {..._headers, ...?extraHeaders},
                body: body == null ? null : jsonEncode(body),
              )
              .timeout(const Duration(seconds: 18));
          break;
        case 'PATCH':
          response = await _client
              .patch(
                uri,
                headers: {..._headers, ...?extraHeaders},
                body: body == null ? null : jsonEncode(body),
              )
              .timeout(const Duration(seconds: 18));
          break;
        case 'DELETE':
          response = await _client.delete(
            uri,
            headers: {..._headers, ...?extraHeaders},
          ).timeout(const Duration(seconds: 18));
          break;
        default:
          response = await _client.get(
            uri,
            headers: {..._headers, ...?extraHeaders},
          ).timeout(const Duration(seconds: 18));
      }
    } on TimeoutException {
      throw Exception('Request timed out. Check the API host and try again.');
    } catch (error) {
      throw Exception('Cannot connect to $uri. $error');
    }

    dynamic payload;
    if (response.body.isNotEmpty) {
      try {
        payload = jsonDecode(response.body);
      } catch (_) {
        payload = response.body;
      }
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (payload is Map<String, dynamic>) {
        final message = readString(payload['message']);
        final error = readString(payload['error']);
        throw Exception(
          message.isNotEmpty
              ? message
              : error.isNotEmpty
                  ? error
                  : 'Request failed (${response.statusCode})',
        );
      }

      if (payload is String && payload.trim().isNotEmpty) {
        throw Exception(payload.trim());
      }

      throw Exception('Request failed (${response.statusCode})');
    }

    return payload;
  }

  @override
  Future<String?> resolveCompanyId() async {
    if (_companyId.isNotEmpty) {
      return _companyId;
    }
    throw Exception(
      'No portal company is configured. Set PORTAL_COMPANY_ID to the Infinity Sports company id.',
    );
  }

  @override
  Future<DashboardStats?> fetchDashboardStats() async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/dashboard/stats',
      queryParameters: companyId == null || companyId.isEmpty
          ? null
          : {'companyId': companyId},
    );
    return DashboardStats.fromJson(asJsonMap(payload));
  }

  @override
  Future<List<StaffTaskRow>> fetchStaffTasks({String status = 'ALL'}) async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/staff-tasks',
      queryParameters: {
        if (companyId != null && companyId.isNotEmpty) 'companyId': companyId,
        if (status.isNotEmpty && status != 'ALL') 'status': status,
      },
    );
    return asJsonList(payload)
        .map((item) => StaffTaskRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<void> createStaffTask({
    required String title,
    String? description,
    String? assignedTo,
    DateTime? dueDate,
  }) async {
    final companyId = await resolveCompanyId();
    await _request(
      'POST',
      '/api/portal/staff-tasks',
      body: {
        'title': title,
        'description': description,
        'assignedTo': assignedTo,
        'dueDate': dueDate?.toUtc().toIso8601String(),
        'status': 'OPEN',
        if (companyId != null && companyId.isNotEmpty)
          'company': {
            'connect': {'id': companyId}
          },
      },
    );
  }

  @override
  Future<String> updateStaffTaskStatus({
    required String taskId,
    required String status,
  }) async {
    await _request(
      'PATCH',
      '/api/portal/staff-tasks/$taskId',
      body: {'status': status},
    );
    return 'Task updated.';
  }

  @override
  Future<void> deleteStaffTask(String taskId) async {
    await _request('DELETE', '/api/portal/staff-tasks/$taskId');
  }

  @override
  Future<List<ClassRow>> fetchClasses() async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/classes',
      queryParameters: companyId == null || companyId.isEmpty
          ? null
          : {'companyId': companyId},
    );
    return asJsonList(payload).map((item) {
      final row = asJsonMap(item);
      final coach = asJsonMap(row['coach']);
      final coachName = [coach['firstName'], coach['lastName']]
          .map((value) => readString(value))
          .where((value) => value.isNotEmpty)
          .join(' ');
      final enrollments = asJsonList(row['enrollments']).map((entry) {
        final enrollment = asJsonMap(entry);
        final member = asJsonMap(enrollment['member']);
        final memberName = [member['firstName'], member['lastName']]
            .map((value) => readString(value))
            .where((value) => value.isNotEmpty)
            .join(' ');
        return {
          'enrollmentId': enrollment['id'],
          'memberId': enrollment['memberId'],
          'memberName': memberName,
          'memberEmail': member['email'],
          'memberPhone': member['phone'],
          'enrolledAt': enrollment['createdAt'],
        };
      }).toList(growable: false);
      return ClassRow.fromJson({
        ...row,
        'coachName': coachName.isEmpty ? null : coachName,
        'enrollments': enrollments,
      });
    }).toList(growable: false);
  }

  @override
  Future<List<JsonMap>> fetchClassMembers() async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/members',
      queryParameters: {
        if (companyId != null && companyId.isNotEmpty) 'companyId': companyId,
        'summary': 'true',
      },
    );
    return asJsonList(payload).map(asJsonMap).toList(growable: false);
  }

  @override
  Future<List<JsonMap>> fetchMembers() async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/members',
      queryParameters: {
        if (companyId != null && companyId.isNotEmpty) 'companyId': companyId,
      },
    );
    return asJsonList(payload).map(asJsonMap).toList(growable: false);
  }

  @override
  Future<void> saveMember({String? memberId, required JsonMap data}) async {
    final companyId = await resolveCompanyId();
    await _request(
      memberId == null ? 'POST' : 'PATCH',
      memberId == null
          ? '/api/portal/members'
          : '/api/portal/members/$memberId',
      body: {
        ...data,
        if (memberId == null && companyId != null)
          'company': {
            'connect': {'id': companyId}
          },
      },
    );
  }

  @override
  Future<void> saveClass({String? classId, required JsonMap data}) async {
    if (classId != null) {
      await _request('PATCH', '/api/portal/classes/$classId', body: data);
      return;
    }
    final companyId = await resolveCompanyId();
    await _request(
      'POST',
      '/api/portal/classes',
      body: {
        ...data,
        if (companyId != null && companyId.isNotEmpty)
          'company': {
            'connect': {'id': companyId},
          },
      },
    );
  }

  @override
  Future<void> deleteClass(String classId) async {
    await _request('DELETE', '/api/portal/classes/$classId');
  }

  @override
  Future<void> enrollClassMember({
    required String classId,
    required String memberId,
  }) async {
    await _request(
      'POST',
      '/api/portal/enrollments',
      body: {
        'class': {
          'connect': {'id': classId},
        },
        'member': {
          'connect': {'id': memberId},
        },
      },
    );
  }

  @override
  Future<void> removeClassEnrollment(String enrollmentId) async {
    await _request('DELETE', '/api/portal/enrollments/$enrollmentId');
  }

  @override
  Future<List<ShopItemRow>> fetchShopItems() async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/shop-items',
      queryParameters: companyId == null || companyId.isEmpty
          ? null
          : {'companyId': companyId},
    );
    return asJsonList(payload)
        .map((item) => ShopItemRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<String> saveShopItem({String? itemId, required JsonMap data}) async {
    final companyId = await resolveCompanyId();
    if (companyId == null) {
      throw Exception('No company is linked to this staff account.');
    }
    final payload = <String, dynamic>{
      ...data,
      if (itemId == null) 'companyId': companyId
    };
    if (itemId == null) {
      await _request('POST', '/api/portal/shop-items', body: payload);
      return 'Shop item created.';
    }
    await _request('PATCH', '/api/portal/shop-items/$itemId', body: payload);
    return 'Shop item updated.';
  }

  @override
  Future<String> deleteShopItem(String itemId) async {
    await _request('DELETE', '/api/portal/shop-items/$itemId');
    return 'Shop item deleted.';
  }

  @override
  Future<String> syncShopItems() async {
    final companyId = await resolveCompanyId();
    if (companyId == null) {
      throw Exception('No company is linked to this staff account.');
    }
    final payload = await _request('POST', '/api/portal/shop-items/publish',
        body: {'companyId': companyId});
    final count = readInt(asJsonMap(payload)['synced']);
    return 'Published $count shop item(s) to the app catalog.';
  }

  @override
  Future<List<InventoryItemRow>> fetchInventory({String status = 'ALL'}) async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/inventory',
      queryParameters: {
        if (companyId != null && companyId.isNotEmpty) 'companyId': companyId,
        if (status.isNotEmpty && status != 'ALL') 'status': status,
      },
    );
    return asJsonList(payload)
        .map((item) => InventoryItemRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<String> adjustInventoryQuantity({
    required String itemId,
    required int delta,
  }) async {
    final current = await _request('GET', '/api/portal/inventory/$itemId');
    final currentQuantity = readInt(asJsonMap(current)['quantity']);
    final nextQuantity = (currentQuantity + delta).clamp(0, 1 << 30);
    await _request(
      'PATCH',
      '/api/portal/inventory/$itemId',
      body: {'quantity': nextQuantity},
    );
    return 'Quantity updated.';
  }

  @override
  Future<void> saveInventoryItem(
      {String? itemId, required JsonMap data}) async {
    final companyId = await resolveCompanyId();
    await _request(
      itemId == null ? 'POST' : 'PATCH',
      itemId == null
          ? '/api/portal/inventory'
          : '/api/portal/inventory/$itemId',
      body: {
        ...data,
        if (itemId == null && companyId != null)
          'company': {
            'connect': {'id': companyId}
          },
      },
    );
  }

  @override
  Future<void> deleteInventoryItem(String itemId) async {
    await _request('DELETE', '/api/portal/inventory/$itemId');
  }

  @override
  Future<List<JsonMap>> fetchFinanceRows(
    FinanceResource resource, {
    Map<String, String> filters = const {},
  }) async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/${resource.apiPath}',
      queryParameters: {
        if (companyId != null && companyId.isNotEmpty) 'companyId': companyId,
        ...filters,
      },
    );
    return asJsonList(payload).map(asJsonMap).toList(growable: false);
  }

  @override
  Future<void> createFinanceRow(
    FinanceResource resource,
    JsonMap data,
  ) async {
    final companyId = await resolveCompanyId();
    await _request(
      'POST',
      '/api/portal/${resource.apiPath}',
      body: {
        ...data,
        if (companyId != null && companyId.isNotEmpty)
          'company': {
            'connect': {'id': companyId},
          },
      },
    );
  }

  @override
  Future<void> updateFinanceRow(
    FinanceResource resource,
    String id,
    JsonMap data,
  ) async {
    await _request('PATCH', '/api/portal/${resource.apiPath}/$id', body: data);
  }

  @override
  Future<void> deleteFinanceRow(FinanceResource resource, String id) async {
    await _request('DELETE', '/api/portal/${resource.apiPath}/$id');
  }

  @override
  Future<List<JsonMap>> fetchSalaryRows() async {
    final payload = await _request(
      'GET',
      '/api/portal/salaries',
      extraHeaders: await _salaryAuthHeaders(),
    );
    return asJsonList(asJsonMap(payload)['rows'])
        .map(asJsonMap)
        .toList(growable: false);
  }

  @override
  Future<JsonMap> saveSalaryRow(JsonMap data) async {
    final payload = await _request(
      'POST',
      '/api/portal/salaries',
      extraHeaders: await _salaryAuthHeaders(),
      body: {'row': data},
    );
    return asJsonMap(asJsonMap(payload)['row']);
  }

  @override
  Future<int> runSalaryPayroll({
    required String month,
    required String date,
    required String method,
    required bool includeDraft,
  }) async {
    final payload = await _request(
      'POST',
      '/api/portal/salaries',
      extraHeaders: await _salaryAuthHeaders(),
      body: {
        'action': 'runPayroll',
        'month': month,
        'date': date,
        'method': method,
        'includeDraft': includeDraft,
      },
    );
    return readInt(asJsonMap(payload)['updated']);
  }

  @override
  Future<JsonMap> fetchCompanySettings() async {
    final payload = await _request(
      'GET',
      '/api/portal/settings',
      extraHeaders: await _salaryAuthHeaders(),
    );
    return asJsonMap(asJsonMap(payload)['settings']);
  }

  @override
  Future<void> saveCompanySettings(JsonMap settings) async {
    await _request(
      'POST',
      '/api/portal/settings',
      extraHeaders: await _salaryAuthHeaders(),
      body: {'settings': settings},
    );
  }

  @override
  Future<List<JsonMap>> fetchCalendarEvents() async {
    final payload = await _request(
      'GET',
      '/api/portal/calendar',
      extraHeaders: await _salaryAuthHeaders(),
    );
    return asJsonList(asJsonMap(payload)['events'])
        .map(asJsonMap)
        .toList(growable: false);
  }

  @override
  Future<JsonMap> saveCalendarEvent({
    String? eventId,
    required JsonMap data,
  }) async {
    final payload = await _request(
      eventId == null ? 'POST' : 'PATCH',
      eventId == null
          ? '/api/portal/calendar'
          : '/api/portal/calendar/$eventId',
      extraHeaders: await _salaryAuthHeaders(),
      body: {'event': data},
    );
    return asJsonMap(asJsonMap(payload)['event']);
  }

  @override
  Future<void> deleteCalendarEvent(String eventId) async {
    await _request(
      'DELETE',
      '/api/portal/calendar/$eventId',
      extraHeaders: await _salaryAuthHeaders(),
    );
  }

  @override
  Future<List<JsonMap>> fetchPortalNews() async {
    final payload = await _request(
      'GET',
      '/api/portal/news',
      extraHeaders: await _salaryAuthHeaders(),
    );
    return asJsonList(asJsonMap(payload)['news'])
        .map(asJsonMap)
        .toList(growable: false);
  }

  @override
  Future<JsonMap> saveNewsItem({String? newsId, required JsonMap data}) async {
    final payload = await _request(
      newsId == null ? 'POST' : 'PATCH',
      newsId == null ? '/api/portal/news' : '/api/portal/news/$newsId',
      extraHeaders: await _salaryAuthHeaders(),
      body: {'news': data},
    );
    return asJsonMap(asJsonMap(payload)['news']);
  }

  @override
  Future<void> setNewsPinned(String newsId, bool pinned) async {
    await _request(
      'PATCH',
      '/api/portal/news/$newsId',
      extraHeaders: await _salaryAuthHeaders(),
      body: {'action': 'pin', 'pinned': pinned},
    );
  }

  @override
  Future<void> deleteNewsItem(String newsId) async {
    await _request(
      'DELETE',
      '/api/portal/news/$newsId',
      extraHeaders: await _salaryAuthHeaders(),
    );
  }

  @override
  Future<List<JsonMap>> fetchPortalDocuments() async {
    final payload = await _request('GET', '/api/portal/documents',
        extraHeaders: await _salaryAuthHeaders());
    return asJsonList(asJsonMap(payload)['documents'])
        .map(asJsonMap)
        .toList(growable: false);
  }

  @override
  Future<List<JsonMap>> fetchPortalDirectory() async {
    final payload = await _request('GET', '/api/portal/directory',
        extraHeaders: await _salaryAuthHeaders());
    return asJsonList(asJsonMap(payload)['entries'])
        .map(asJsonMap)
        .toList(growable: false);
  }

  @override
  Future<BookingOverviewResponse> fetchBookingsOverview(
      BookingFilters filters) async {
    final companyId = await resolveCompanyId();
    final payload = await _request(
      'GET',
      '/api/portal/bookings/overview',
      queryParameters: filters.toQueryParameters(companyId),
    );
    return BookingOverviewResponse.fromJson(asJsonMap(payload));
  }

  @override
  Future<void> updateBookingCourtRates(List<BookingCourtRate> rates) async {
    await _request(
      'PATCH',
      '/api/portal/bookings/court-rates',
      body: {
        'rates': rates
            .map((rate) => {
                  'name': rate.name,
                  'hourlyRate': rate.hourlyRate,
                  'rewardPointsPerHour': rate.rewardPointsPerHour,
                })
            .toList(growable: false),
      },
    );
  }

  @override
  Future<Map<String, Map<String, List<String>>>> fetchBlockedSlots(
      {String? date}) async {
    final payload = await _request(
      'GET',
      '/api/booking/blocked-slots',
      queryParameters: date == null || date.isEmpty ? null : {'date': date},
    );
    final blocked = asJsonMap(asJsonMap(payload)['blocked']);
    return blocked.map(
      (day, courts) => MapEntry(
        day,
        asJsonMap(courts).map(
          (court, values) => MapEntry(
            court,
            asJsonList(values)
                .map((item) => readString(item))
                .where((item) => item.isNotEmpty)
                .toList(growable: false),
          ),
        ),
      ),
    );
  }

  @override
  Future<Map<String, Map<String, List<String>>>> fetchBookedSlots({
    required String startDate,
    required String endDate,
  }) async {
    final payload = await _request(
      'GET',
      '/api/booking/booked-slots',
      queryParameters: {
        'startDate': startDate,
        'endDate': endDate,
      },
    );
    final booked = asJsonMap(asJsonMap(payload)['booked']);
    return booked.map(
      (date, courts) => MapEntry(
        date,
        asJsonMap(courts).map(
          (court, values) => MapEntry(
            court,
            asJsonList(values)
                .map((item) => readString(item))
                .where((item) => item.isNotEmpty)
                .toList(growable: false),
          ),
        ),
      ),
    );
  }

  @override
  Future<void> createBooking({
    required String courtName,
    required DateTime startTime,
    required DateTime endTime,
    required String customerName,
    required String customerPhone,
    String? customerEmail,
  }) async {
    final companyId = await resolveCompanyId();
    if (companyId == null || companyId.isEmpty) {
      throw Exception('Unable to resolve a company for booking.');
    }

    await _request(
      'POST',
      '/api/portal/bookings',
      body: {
        'company': {
          'connect': {'id': companyId}
        },
        'startTime': startTime.toUtc().toIso8601String(),
        'endTime': endTime.toUtc().toIso8601String(),
        'status': 'PENDING',
        'isPaid': false,
        'facilityArea': courtName,
        'customerName': customerName,
        'customerPhone': customerPhone,
        'customerEmail': customerEmail,
        'notes': 'Booking from mobile app',
        'source': 'APP',
      },
    );
  }

  @override
  Future<String> confirmBooking({
    required String bookingId,
    required String companyId,
  }) async {
    await _request(
      'PATCH',
      '/api/portal/bookings/$bookingId',
      body: {
        'status': 'CONFIRMED',
      },
    );
    return 'Booking confirmed.';
  }

  @override
  Future<String> cancelBooking({
    required String bookingId,
    required String companyId,
  }) async {
    await _request('PATCH', '/api/portal/bookings/$bookingId',
        body: {'status': 'CANCELLED'});
    return 'Booking cancelled.';
  }

  @override
  Future<String> updateBooking({
    required String bookingId,
    required String companyId,
    required DateTime startTime,
    required DateTime endTime,
    required String facilityArea,
    required String status,
    required String customerName,
    required String customerPhone,
    String? customerEmail,
    String? notes,
  }) async {
    await _request('PATCH', '/api/portal/bookings/$bookingId', body: {
      'startTime': startTime.toUtc().toIso8601String(),
      'endTime': endTime.toUtc().toIso8601String(),
      'facilityArea': facilityArea,
      'status': status,
      'customerName': customerName,
      'customerPhone': customerPhone,
      'customerEmail': customerEmail,
      'notes': notes,
    });
    return 'Booking updated.';
  }

  @override
  Future<String> recordBookingPayment({
    required String bookingId,
    required String companyId,
    required double amount,
    required String method,
    bool confirmBooking = false,
  }) async {
    final normalizedAmount = amount.round();
    if (normalizedAmount <= 0) {
      throw Exception('Payment amount must be greater than 0.');
    }

    if (confirmBooking) {
      await _request(
        'PATCH',
        '/api/portal/bookings/$bookingId',
        body: {
          'status': 'CONFIRMED',
        },
      );
    }

    await _request(
      'POST',
      '/api/portal/bookings/$bookingId/payments',
      body: {
        'amount': normalizedAmount,
        'method': method,
        'status': 'PAID',
      },
    );

    return confirmBooking
        ? 'Payment recorded and booking confirmed.'
        : 'Payment recorded.';
  }

  @override
  Future<List<PackageOption>> fetchPackages() async {
    final payload = await _request('GET', '/api/portal/packages');
    return asJsonList(payload)
        .map((item) => PackageOption.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<List<PackageRegistrationRow>> fetchRegistrations(
      RegistrationFilters filters) async {
    final params = <String, String>{};
    if (filters.packageName.isNotEmpty) {
      params['packageName'] = filters.packageName;
    }
    if (filters.resolvedStartDate != null) {
      params['startDate'] = filters.resolvedStartDate!;
    }
    if (filters.resolvedEndDate != null) {
      params['endDate'] = filters.resolvedEndDate!;
    }
    if (filters.search.isNotEmpty) params['search'] = filters.search;

    final payload = await _request(
      'GET',
      '/api/portal/package-registrations',
      queryParameters: params,
    );

    return asJsonList(payload)
        .map((item) => PackageRegistrationRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<RegistrationTotals> fetchRegistrationTotals(
      RegistrationFilters filters) async {
    final params = <String, String>{};
    if (filters.packageName.isNotEmpty) {
      params['packageName'] = filters.packageName;
    }
    if (filters.resolvedStartDate != null) {
      params['startDate'] = filters.resolvedStartDate!;
    }
    if (filters.resolvedEndDate != null) {
      params['endDate'] = filters.resolvedEndDate!;
    }

    final payload = await _request(
      'GET',
      '/api/portal/package-registrations/totals',
      queryParameters: params,
    );

    return RegistrationTotals.fromJson(asJsonMap(payload));
  }

  @override
  Future<String> recordRegistrationPayment({
    required String registrationId,
    required double amountPaid,
    required String paymentMethod,
    required String privateNote,
  }) async {
    await _request(
        'POST', '/api/portal/package-registrations/$registrationId/mark-paid',
        body: {
          'amountPaid': amountPaid,
          'paymentMethod': paymentMethod,
          'privateNote': privateNote,
        });
    return 'Payment recorded.';
  }

  @override
  Future<String> markRegistrationUnpaid({
    required String registrationId,
    required String reason,
  }) async {
    await _request(
        'POST', '/api/portal/package-registrations/$registrationId/mark-unpaid',
        body: {'voidReason': reason});
    return 'Current cycle marked unpaid.';
  }

  @override
  Future<String> addRegistrationSession({
    required String registrationId,
    required String reason,
  }) async {
    await _request('POST',
        '/api/portal/package-registrations/$registrationId/session-adjustment',
        body: {'reason': reason});
    return 'Session added.';
  }

  @override
  Future<String> updateRegistration({
    required String registrationId,
    required JsonMap data,
  }) async {
    await _request('PATCH', '/api/portal/package-registrations/$registrationId',
        body: data);
    return 'Registration updated.';
  }

  @override
  Future<Map<String, Set<String>>> fetchCanceledSessionsByPackage({
    String? packageName,
    String? startDate,
    String? endDate,
  }) async {
    final payload = await _request(
      'GET',
      '/api/portal/package-session-canceled',
      queryParameters: {
        if (packageName != null && packageName.isNotEmpty)
          'packageName': packageName,
        if (startDate != null && startDate.isNotEmpty) 'startDate': startDate,
        if (endDate != null && endDate.isNotEmpty) 'endDate': endDate,
      },
    );

    final grouped = <String, Set<String>>{};
    for (final item in asJsonList(payload)) {
      final row = asJsonMap(item);
      final pkg = readString(row['packageName']);
      final rawDate = readString(row['sessionDate']);
      if (pkg.isEmpty || rawDate.isEmpty) continue;
      final parsed = DateTime.tryParse(rawDate);
      final key = parsed == null
          ? rawDate.substring(0, rawDate.length.clamp(0, 10))
          : localDateInput(parsed);
      grouped.putIfAbsent(pkg, () => <String>{}).add(key);
    }
    return grouped;
  }

  @override
  Future<List<CompetitionRegistrationRow>> fetchCompetitions(
      CompetitionFilters filters) async {
    final payload = await _request(
      'GET',
      '/api/portal/competition-registrations',
      queryParameters: filters.toQueryParameters(),
    );
    final rows = asJsonList(payload)
        .map((item) => CompetitionRegistrationRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
    final search = filters.search.trim().toLowerCase();
    if (search.isEmpty) return rows;
    return rows.where((row) {
      final haystack = [
        row.id,
        row.competitionType,
        row.displayName,
        row.customerPhone ?? '',
        row.gender ?? '',
        ...row.players,
      ].join(' ').toLowerCase();
      return haystack.contains(search);
    }).toList(growable: false);
  }

  @override
  Future<String> updateCompetition({
    required String registrationId,
    required JsonMap data,
  }) async {
    await _request(
        'PATCH', '/api/portal/competition-registrations/$registrationId',
        body: data);
    return 'Competition registration updated.';
  }

  @override
  Future<String> deleteCompetition(String registrationId) async {
    await _request(
        'DELETE', '/api/portal/competition-registrations/$registrationId');
    return 'Competition registration deleted.';
  }

  @override
  Future<List<PackageRegistrationRow>> fetchSummerCampRegistrations({
    String search = '',
  }) async {
    final rows = await fetchRegistrations(RegistrationFilters.initial());
    final term = search.trim().toLowerCase();
    return rows.where((row) {
      if (!isSummerCampPackageName(row.packageName)) return false;
      if (term.isEmpty) return true;
      final haystack = [
        row.id,
        row.packageName,
        row.customerName,
        row.customerPhone,
        row.customerEmail ?? '',
        row.playerCode ?? '',
        row.planLabel ?? '',
      ].join(' ').toLowerCase();
      return haystack.contains(term);
    }).toList(growable: false);
  }

  @override
  Future<List<GuestAccountRow>> fetchGuestAccounts({
    String search = '',
  }) async {
    final payload = await _request(
      'GET',
      '/api/portal/guest-accounts',
      queryParameters: search.trim().isEmpty ? null : {'search': search.trim()},
    );
    return asJsonList(payload)
        .map((item) => GuestAccountRow.fromJson(asJsonMap(item)))
        .where((item) => item.email.isNotEmpty || item.displayName.isNotEmpty)
        .toList(growable: false);
  }

  @override
  Future<List<MemberInvoiceRow>> fetchMemberInvoices(String email) async {
    final payload = await _request(
      'GET',
      '/api/portal/me/invoices',
      extraHeaders: {'x-member-email': email.trim()},
    );
    return asJsonList(payload)
        .map((item) => MemberInvoiceRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<List<GuestPointAdjustmentRow>> fetchGuestPointAdjustments(
      String email) async {
    final payload = await _request(
      'GET',
      '/api/portal/guest-accounts/${Uri.encodeComponent(email)}/point-adjustments',
    );
    return asJsonList(payload)
        .map((item) => GuestPointAdjustmentRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<void> adjustGuestPoints({
    required GuestAccountRow guest,
    required int points,
    required String reason,
    required String requestId,
  }) async {
    await _request(
      'POST',
      '/api/portal/guest-accounts/${Uri.encodeComponent(guest.email)}/point-adjustment',
      body: {'points': points, 'reason': reason, 'requestId': requestId},
    );
  }

  @override
  Future<void> deleteGuestAccount(GuestAccountRow guest) async {
    await _request(
      'DELETE',
      '/api/portal/guest-accounts/${Uri.encodeComponent(guest.email)}',
    );
  }

  @override
  Future<List<CoachRow>> fetchCoaches() async {
    dynamic payload;
    try {
      payload = await _request('GET', '/api/portal/landing-coaches');
    } catch (_) {
      final companyId = await resolveCompanyId();
      payload = await _request(
        'GET',
        '/api/portal/coaches',
        queryParameters: companyId == null || companyId.isEmpty
            ? null
            : {'companyId': companyId},
      );
    }
    return asJsonList(payload)
        .map((item) => CoachRow.fromJson(asJsonMap(item)))
        .where((item) => item.name.trim().isNotEmpty)
        .toList(growable: false)
      ..sort((a, b) {
        final order = a.order.compareTo(b.order);
        return order != 0 ? order : a.name.compareTo(b.name);
      });
  }

  @override
  Future<List<LandingCoachRow>> fetchLandingCoaches() async {
    final payload = await _request('GET', '/api/portal/landing-coaches');
    return asJsonList(payload)
        .map((item) => LandingCoachRow.fromJson(asJsonMap(item)))
        .toList(growable: false);
  }

  @override
  Future<void> createRegistration({
    required PackageOption package,
    required String customerName,
    required String customerPhone,
    String? customerEmail,
    int? customerAge,
    DateTime? periodStartsAt,
  }) async {
    final priceSnapshot = registrationPriceSnapshot(package);
    await _request(
      'POST',
      '/api/portal/package-registrations',
      body: {
        'packageName': package.name,
        'customerName': customerName,
        'customerPhone': customerPhone,
        'customerEmail': customerEmail,
        'customerAge': customerAge,
        'sessionsLeft':
            package.sessionsCount > 0 ? package.sessionsCount : null,
        'planLabel': package.name,
        'basePriceJod': priceSnapshot,
        'periodStartsAt': periodStartsAt?.toUtc().toIso8601String(),
      },
    );
  }
}
