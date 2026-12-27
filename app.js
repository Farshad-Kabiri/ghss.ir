const API_URL = window.location.origin;

function moneyDigits(value) {
    return String(value == null ? '' : value).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
}
function formatMoneyDots(value) {
    const digits = moneyDigits(value);
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

let units = [];
let payments = [];
let statistics = {};
let balanceChart = null;
let paymentsChart = null;

document.addEventListener('DOMContentLoaded', async function() {
    if (!document.getElementById('unitsTable') && !document.getElementById('totalUnits')) return;
    await loadUnits();
    await loadPayments();
    await loadStatistics();
    displayUnits(units);
    displayPayments(payments);
    displayStatistics();
});

async function loadUnits() {
    try {
        const response = await fetch(`${API_URL}/api/units`);
        const data = await response.json();
        units = Array.isArray(data) ? data : [];
    } catch (error) {
        console.error('خطا:', error);
    }
}

async function loadPayments() {
    try {
        const response = await fetch(`${API_URL}/api/payments`);
        const data = await response.json();
        payments = Array.isArray(data) ? data : [];
    } catch (error) {
        console.error('خطا:', error);
    }
}

async function loadStatistics() {
    try {
        const response = await fetch(`${API_URL}/api/statistics`);
        const data = await response.json();
        statistics = data && typeof data === 'object' && !data.error ? data : {};
    } catch (error) {
        console.error('خطا:', error);
    }
}

function formatCurrency(value) {
    return new Intl.NumberFormat('fa-IR').format(value);
}

function moneyPos(unit) {
    const open = (Number(unit.balance) || 0) + (Number(unit.priorDue) || 0);
    const bal = Number(unit.miscBalance) || 0;
    const cut = unit.miscApply ? bal : 0;
    const debt = open - cut;
    return { debt, credit: cut };
}

function displayUnits(unitsData) {
    const container = document.getElementById('unitsTable');
    if (!container) return;

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>شماره</th>
                    <th>مالک</th>
                    <th>تماس</th>
                    <th>شارژ</th>
                    <th>کل بدهی</th>
                    <th>وضعیت</th>
                    <th>آخرین پرداخت</th>
                    <th>عملیات</th>
                </tr>
            </thead>
            <tbody>
                ${(Array.isArray(unitsData) ? unitsData : []).length === 0 ? '<tr><td colspan="8" style="text-align:center;color:#95a5a6;">موردی با این عبارت پیدا نشد</td></tr>' : unitsData.map(unit => `
                    <tr>
                        <td data-label="شماره"><strong>${unit.unitNumber}</strong></td>
                        <td data-label="مالک">${unit.ownerName}</td>
                        <td data-label="تماس">${unit.phoneNumber || '-'}</td>
                        <td data-label="شارژ">${formatCurrency(unit.annualCharge || 0)} ریال</td>
                        <td data-label="کل بدهی">${formatCurrency(moneyPos(unit).debt)} ریال${moneyPos(unit).credit > 0 ? `<div style="color:#0e7490;font-size:12px;">بستانکار −${formatCurrency(moneyPos(unit).credit)}</div>` : ''}</td>
                        <td data-label="وضعیت">
                            <span class="badge ${moneyPos(unit).debt <= 0 ? 'paid' : 'overdue'}">
                                ${moneyPos(unit).debt <= 0 ? '✓ تصفیه' : '✕ متأخر'}
                            </span>
                            ${moneyPos(unit).debt <= 0 && moneyPos(unit).credit > 0 ? `<button type="button" class="act" style="background:#0e7490;color:#f0fdfa;cursor:default;margin-top:6px;">بستانکار ${formatCurrency(moneyPos(unit).credit)}</button>` : ''}
                        </td>
                        <td data-label="آخرین پرداخت">${unit.lastPaymentDate || '-'}</td>
                        <td data-label="عملیات">
                            <div class="row-actions">
                                <button class="act act-profile" title="پروفایل" onclick="location.href='unit-profile.html?id=${encodeURIComponent(unit.id)}'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="3.2"/><path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19"/></svg>پروفایل</button>
                                <button class="act act-edit" title="ویرایش" onclick="editUnit('${unit.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13 7l4 4"/></svg>ویرایش</button>
                                <button class="act act-delete" title="حذف" onclick="deleteUnit('${unit.id}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 7h14"/><path d="M9 7V5h6v2"/><path d="M8 7l1 12h6l1-12"/></svg>حذف</button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

function displayPayments(paymentsData) {
    const container = document.getElementById('paymentsTable');
    if (!container) return;

    // گروپ بندی پرداخت‌ها بر اساس واحد
    const groupedByUnit = {};
    paymentsData.forEach(payment => {
        if (!groupedByUnit[payment.unitNumber]) {
            groupedByUnit[payment.unitNumber] = [];
        }
        groupedByUnit[payment.unitNumber].push(payment);
    });

    let html = '';
    Object.keys(groupedByUnit).sort().forEach(unitNumber => {
        const unitPayments = groupedByUnit[unitNumber];
        const unit = units.find(u => u.unitNumber === unitNumber);
        
        html += `
            <div class="payment-unit-section">
                <h3><i class="fas fa-building"></i> واحد ${unitNumber}</h3>
                <p style="color: #7f8c8d; margin-bottom: 10px;">مالک: ${unit?.ownerName || '-'}</p>
                <table class="data-table" style="margin-bottom: 20px;">
                    <thead>
                        <tr>
                            <th>تاریخ</th>
                            <th>مبلغ</th>
                            <th>نوع</th>
                            <th>وضعیت</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${unitPayments.map(p => `
                            <tr>
                                <td>${p.date}</td>
                                <td>${formatCurrency(p.amount)} ریال</td>
                                <td>${p.type === 'monthly' ? 'ماهانه' : p.type === 'penalty' ? 'جریمه' : 'سایر'}</td>
                                <td><span class="badge ${p.status === 'confirmed' ? 'paid' : 'pending'}">${p.status === 'confirmed' ? '✓ تایید' : '⏳ منتظر'}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    });

    container.innerHTML = html || '<p style="text-align:center; color:#999;">هیچ پرداختی ثبت نشده است</p>';
}

function displayStatistics() {
    if (!statistics || typeof statistics !== 'object') return;

    const totalUnitsEl = document.getElementById('totalUnits');
    if (totalUnitsEl) totalUnitsEl.textContent = statistics.totalUnits || 0;
    const totalBalanceEl = document.getElementById('totalBalance');
    if (totalBalanceEl) totalBalanceEl.textContent = formatCurrency(statistics.totalBalance || 0) + ' ریال';
    const totalCreditEl = document.getElementById('totalCredit');
    if (totalCreditEl) totalCreditEl.textContent = formatCurrency(statistics.totalCredit || 0) + ' ریال';
    const totalChargeEl = document.getElementById('totalCharge');
    if (totalChargeEl) totalChargeEl.textContent = formatCurrency(statistics.totalCharge || 0) + ' ریال';
    const currentYearChargeEl = document.getElementById('currentYearCharge');
    if (currentYearChargeEl) currentYearChargeEl.textContent = formatCurrency(statistics.currentYearCharge || 0) + ' ریال';
    const futureCard = document.getElementById('futureChargesCard');
    const futureList = document.getElementById('futureChargesList');
    if (futureCard && futureList) {
        const upcoming = (statistics.yearlyCharges || []).filter(item => Number(item.year) > 1405);
        futureCard.style.display = upcoming.length ? '' : 'none';
        futureList.textContent = upcoming.map(item => {
            const amount = item.amount === null || item.amount === undefined || item.amount === '' ? '—' : formatCurrency(item.amount) + ' ریال';
            return (item.displayYear || item.year) + ': ' + amount;
        }).join(' | ');
    }
    const totalPaymentsEl = document.getElementById('totalPayments');
    if (totalPaymentsEl) totalPaymentsEl.textContent = (statistics.confirmedPayments || 0) + (statistics.pendingPayments || 0);
    
    // نمایش آمار پرداخت‌های معلق
    if (document.getElementById('pendingPaymentsCount')) {
        document.getElementById('pendingPaymentsCount').textContent = statistics.pendingPayments || 0;
    }
    if (document.getElementById('pendingPaymentsAmount')) {
        document.getElementById('pendingPaymentsAmount').textContent = formatCurrency(statistics.pendingAmount || 0) + ' ریال';
    }
    
    displayConfirmedPayments();
    drawCoverageCharts();

    // نمودار توزیع موجودی
    drawBalanceChart();
    drawPaymentsChart();
    drawBalanceLineChart();
    drawUndonePaymentsChart();
}

function displayUndonePayments() {
    const container = document.getElementById('undonePaymentsContainer');
    if (!container) return;
    
    const undone = statistics.undonePayments || [];
    
    if (undone.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #27ae60; padding: 20px;"><i class="fas fa-check-circle"></i> تمام پرداخت‌ها تکمیل شده‌اند!</p>';
        return;
    }
    
    let html = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>واحد</th>
                    <th>مالک</th>
                    <th>مبلغ</th>
                    <th>نوع</th>
                    <th>تاریخ</th>
                    <th>وضعیت</th>
                </tr>
            </thead>
            <tbody>
                ${undone.map(p => `
                    <tr>
                        <td data-label="واحد"><strong>${p.unitNumber}</strong></td>
                        <td data-label="مالک">${p.ownerName}</td>
                        <td data-label="مبلغ">${formatCurrency(p.amount)} ریال</td>
                        <td data-label="نوع">${p.type === 'annual' ? 'سالانه' : p.type === 'penalty' ? 'جریمه' : 'سایر'}</td>
                        <td data-label="تاریخ">${p.date}</td>
                        <td data-label="وضعیت"><span class="badge pending">⏳ منتظر تایید</span></td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.innerHTML = html;
}


function displayConfirmedPayments() {
    const container = document.getElementById('confirmedPaymentsContainer');
    if (!container) return;
    const list = statistics.confirmedPaymentsList || (statistics.recentPayments || []).filter(p => p.status === 'confirmed');
    if (!list.length) {
        container.innerHTML = '<p style="text-align:center; color:#999; padding:20px;">پرداخت تأییدشده‌ای ثبت نشده است</p>';
        return;
    }
    container.innerHTML = `
        <table class="data-table">
            <thead><tr><th>واحد</th><th>مالک</th><th>مبلغ</th><th>نوع</th><th>تاریخ</th><th>وضعیت</th></tr></thead>
            <tbody>
                ${list.map(p => `
                    <tr>
                        <td data-label="واحد"><strong>${p.unitNumber ?? '-'}</strong></td>
                        <td data-label="مالک">${p.ownerName || '-'}</td>
                        <td data-label="مبلغ">${formatCurrency(p.amount)} ریال</td>
                        <td data-label="نوع">${p.type === 'annual' ? 'شارژ سالانه' : p.type === 'penalty' ? 'جریمه' : 'سایر'}</td>
                        <td data-label="تاریخ">${p.date || '-'}</td>
                        <td data-label="وضعیت"><span class="badge paid">✓ تأییدشده</span></td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

let coveragePieChart = null;
let coverageBarChart = null;
let coverageYearsChart = null;
function coveragePercent(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 100);
}
function drawCoverageCharts() {
    const select = document.getElementById('coverageItem');
    const summary = document.getElementById('coverageSummary');
    const items = (statistics && statistics.coverage) || [];
    if (!select) return;
    const previous = select.value;
    select.innerHTML = items.map(item => `<option value="${item.id}">${item.title}</option>`).join('');
    if (previous && items.some(item => item.id === previous)) select.value = previous;
    else {
        const current = items.find(item => item.id === 'year-' + (statistics.currentChargeYear || 1405));
        if (current) select.value = current.id;
    }
    const item = items.find(entry => entry.id === select.value) || items[0];
    const pie = document.getElementById('coveragePie');
    const bar = document.getElementById('coverageBar');
    const years = document.getElementById('coverageYearsBar');
    if (!item || !pie || !bar) {
        if (summary) summary.textContent = 'هنوز موردی برای نمودار نیست.';
        return;
    }
    const paidPct = coveragePercent(item.paid, item.total);
    const unpaidPct = item.total ? 100 - paidPct : 0;
    const scope = item.kind === 'year'
        ? 'از ' + item.total.toLocaleString('fa-IR') + ' واحد'
        : 'از ' + item.total.toLocaleString('fa-IR') + ' واحدی که این مورد برایشان ثبت شده';
    if (summary) {
        summary.textContent = item.title + ': ' + item.paid.toLocaleString('fa-IR') + ' مالک پرداخت کرده‌اند (' + paidPct.toLocaleString('fa-IR') + '٪) و ' + item.unpaid.toLocaleString('fa-IR') + ' مالک پرداخت نکرده‌اند (' + unpaidPct.toLocaleString('fa-IR') + '٪) — ' + scope;
    }
    if (coveragePieChart) coveragePieChart.destroy();
    coveragePieChart = new Chart(pie, {
        type: 'pie',
        data: {
            labels: ['پرداخت کرده‌اند ' + paidPct + '٪', 'پرداخت نکرده‌اند ' + unpaidPct + '٪'],
            datasets: [{ data: [item.paid, item.unpaid], backgroundColor: ['#2d6a4f', '#e76f51'], borderColor: '#fff', borderWidth: 2 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: window.innerWidth < 768 ? 'bottom' : 'top', labels: { font: { size: window.innerWidth < 768 ? 12 : 14 }, color: '#1b4332' } } } }
    });
    if (coverageBarChart) coverageBarChart.destroy();
    coverageBarChart = new Chart(bar, {
        type: 'bar',
        data: {
            labels: ['پرداخت کرده‌اند', 'پرداخت نکرده‌اند'],
            datasets: [{ label: 'تعداد مالک', data: [item.paid, item.unpaid], backgroundColor: ['#2d6a4f', '#e76f51'] }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });
    if (!years) return;
    const yearItems = items.filter(entry => entry.kind === 'year');
    if (coverageYearsChart) coverageYearsChart.destroy();
    coverageYearsChart = new Chart(years, {
        type: 'bar',
        data: {
            labels: yearItems.map(entry => entry.title),
            datasets: [
                { label: 'پرداخت کرده‌اند', data: yearItems.map(entry => entry.paid), backgroundColor: '#2d6a4f' },
                { label: 'پرداخت نکرده‌اند', data: yearItems.map(entry => entry.unpaid), backgroundColor: '#e76f51' }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { labels: { font: { size: 13 }, color: '#1b4332' } } },
            scales: {
                x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
                y: { stacked: true, beginAtZero: true, ticks: { precision: 0, font: { size: window.innerWidth < 768 ? 11 : 12 } } }
            }
        }
    });
}

function drawUndonePaymentsChart() {
    const ctx = document.getElementById('undonePaymentsChart');
    if (!ctx) return;
    
    const undone = statistics.undonePayments || [];
    const byType = {
        'سالانه': undone.filter(p => p.type === 'annual').length,
        'جریمه': undone.filter(p => p.type === 'penalty').length,
        'سایر': undone.filter(p => p.type === 'other').length
    };
    
    const ctx2 = ctx;
    if (window.undonePaymentsChart) window.undonePaymentsChart.destroy();
    
    window.undonePaymentsChart = new Chart(ctx2, {
        type: 'pie',
        data: {
            labels: Object.keys(byType),
            datasets: [{
                data: Object.values(byType),
                backgroundColor: ['#f39c12', '#e74c3c', '#95a5a6'],
                borderColor: '#fff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    labels: { font: { size: 14 }, color: '#2c3e50' }
                }
            }
        }
    });
}

function drawBalanceChart() {
    const ctx = document.getElementById('balanceChart');
    if (!ctx) return;

    const statusCounts = {
        'تصفیه': units.filter(u => moneyPos(u).debt <= 0).length,
        'متأخر': units.filter(u => moneyPos(u).debt > 0).length
    };

    if (balanceChart) balanceChart.destroy();

    balanceChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(statusCounts),
            datasets: [{
                data: Object.values(statusCounts),
                backgroundColor: ['#27ae60', '#e74c3c'],
                borderColor: '#fff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    labels: { font: { size: 14 }, color: '#2c3e50' }
                }
            }
        }
    });
}

function drawPaymentsChart() {
    const ctx = document.getElementById('paymentsChart');
    if (!ctx) return;

    const paymentTypes = {
        'سالانه': statistics.paymentsByType?.annual || statistics.paymentsByType?.monthly || 0,
        'جریمه': statistics.paymentsByType?.penalty || 0,
        'سایر': statistics.paymentsByType?.other || 0
    };

    if (paymentsChart) paymentsChart.destroy();

    paymentsChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(paymentTypes),
            datasets: [{
                label: 'تعداد پرداخت‌ها',
                data: Object.values(paymentTypes),
                backgroundColor: ['#3498db', '#e74c3c', '#9b59b6'],
                borderRadius: 5
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    labels: { color: '#2c3e50', font: { size: 12 } }
                }
            },
            scales: {
                x: { ticks: { color: '#7f8c8d' } },
                y: { ticks: { color: '#7f8c8d' } }
            }
        }
    });
}

function drawBalanceLineChart() {
    const ctx = document.getElementById('balanceLineChart');
    const box = document.getElementById('balanceByUnit');
    if (!ctx) return;
    const list = Array.isArray(units) ? units : [];
    if (box) {
        const debtOf = (u) => moneyPos(u).debt;
        const rows = list.map(u => {
            const pos = moneyPos(u);
            const last = formatCurrency(pos.debt);
            return '<tr><td>' + (u.unitNumber || '') + '</td><td>' + Number(u.area || 0).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + '</td><td>' + formatCurrency(u.annualCharge || 0) + '</td><td>' + formatCurrency(u.balance || 0) + '</td><td>' + formatCurrency(u.priorDue || 0) + '</td><td>' + (pos.credit > 0 ? ('−' + formatCurrency(pos.credit)) : '۰') + '</td><td>' + last + '</td></tr>';
        }).join('');
        box.innerHTML = '<table class="data-table"><thead><tr><th>واحد</th><th>متراژ</th><th>شارژ ۱۴۰۵</th><th>مانده جاری</th><th>سال‌های قبل</th><th>بستانکار</th><th>کل بدهی</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7">واحدی نیست</td></tr>') + '</tbody></table>';
    }
    if (window.balanceLineChart) window.balanceLineChart.destroy();
    window.balanceLineChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: list.map(u => 'واحد ' + (u.unitNumber || '')),
            datasets: [{
                label: 'کل بدهی (ریال)',
                data: list.map(u => moneyPos(u).debt),
                borderColor: '#1e7a46',
                backgroundColor: 'rgba(30, 122, 70, 0.15)',
                fill: true,
                tension: 0.3,
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { labels: { color: '#2c3e50', font: { size: 12 } } }
            },
            scales: {
                x: { ticks: { color: '#7f8c8d' } },
                y: { ticks: { color: '#7f8c8d' }, beginAtZero: true }
            }
        }
    });
}

function normalizeSearch(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
        .replace(/ي/g, 'ی')
        .replace(/ك/g, 'ک')
        .replace(/‌/g, '')
        .trim();
}

function unitMatchesSearch(unit, term) {
    if (!term) return true;
    const haystack = [
        unit.unitNumber,
        unit.ownerName,
        unit.phoneNumber,
        unit.email,
        unit.floor
    ].map(normalizeSearch).join(' ');
    return haystack.includes(term);
}

function searchUnits() {
    const term = normalizeSearch(document.getElementById('searchUnits')?.value);
    const list = Array.isArray(units) ? units : [];
    displayUnits(list.filter(u => unitMatchesSearch(u, term)));
}

function showTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    
    const tab = document.getElementById(tabName);
    if (tab) {
        tab.classList.add('active');
        event?.target?.classList.add('active');
        
        if (tabName === 'statisticsTab') {
            refreshDashboard();
        }
        if (tabName === 'chargesTab') loadYearlyCharges();
    }
}

function renderYearlyCharges(charges) {
    const grid = document.getElementById('yearlyChargeGrid');
    if (!grid) return;
    const rows = (charges || []).map(item => {
        const custom = Number(item.year) <= 1387;
        const future = Number(item.year) > 1405;
        const amount = item.amount === null || item.amount === undefined || item.amount === '' ? '' : item.amount;
        return `
        <tr>
            <td data-label="سال" class="year-plain">${custom ? `<input class="year-display-input" data-year="${item.year}" type="text" maxlength="20" placeholder="سال" value="${String(item.displayYear || '').replace(/"/g, '&quot;')}">` : ('<span class="year-plain">' + item.year + (future ? ' (آینده)' : '') + '</span>')}</td>
            <td data-label="عنوان تعرفه"><input class="year-label-input" data-year="${item.year}" type="text" maxlength="80" placeholder="${custom ? 'عنوان تعرفه، مثلاً عوارض' : 'شارژ'}" value="${String(item.label || '').replace(/"/g, '&quot;')}"></td>
            <td data-label="نام واحد"><input class="year-unit-input" data-year="${item.year}" type="text" maxlength="80" placeholder="نام واحد" value="${String(item.unitName || '').replace(/"/g, '&quot;')}"></td>
            <td data-label="مبلغ (ریال)"><input class="year-charge-input money-input" data-year="${item.year}" type="text" inputmode="numeric" placeholder="${custom ? 'مثلاً 2.000.000' : '0'}" value="${amount === '' ? '' : formatMoneyDots(amount)}"></td>
            <td data-label="">${future ? `<button type="button" class="charge-act danger" onclick="removeFutureChargeYear(${item.year})"><svg class="btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M8 3h8l1 2h4v2H3V5h4z"/><path fill="#fff" d="M6 9h12l-1 12H7z"/><path fill="#9b2226" d="M10 11h1.6v7H10zm2.8 0h1.6v7h-1.6z"/></svg> حذف</button>` : ''}</td>
        </tr>`;
    }).join('');
    grid.innerHTML = `<table class="units-table"><thead><tr><th>سال</th><th>عنوان تعرفه</th><th>نام واحد</th><th>مبلغ (ریال)</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}

let extraItems = [];

function renderExtraItems() {
    const grid = document.getElementById('extraItemGrid');
    if (!grid) return;
    const rows = (extraItems || []).map(item => {
        const title = String(item.title || '').replace(/"/g, '&quot;');
        const nameCell = item.builtin
            ? title
            : `<input class="extra-title-input" data-id="${item.id}" data-builtin="0" type="text" maxlength="40" placeholder="مثلاً تلفن" value="${title}" onchange="persistExtraTitle()">`;
        const action = item.builtin
            ? ''
            : `<button type="button" class="charge-act danger" onclick="removeExtraItem('${item.id}')"><svg class="btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M8 3h8l1 2h4v2H3V5h4z"/><path fill="#fff" d="M6 9h12l-1 12H7z"/><path fill="#9b2226" d="M10 11h1.6v7H10zm2.8 0h1.6v7h-1.6z"/></svg> حذف</button>`;
        const amount = item.amount == null || item.amount === '' ? '' : formatMoneyDots(item.amount);
        return `<tr><td data-label="مورد">${item.builtin ? `<input class="extra-title-input" data-id="${item.id}" data-builtin="1" type="hidden" value="${title}">${nameCell}` : nameCell}</td><td data-label="مبلغ برای ۱۰۰۰ متر (ریال)"><input class="extra-amount-input money-input" data-id="${item.id}" type="text" inputmode="numeric" placeholder="0" value="${amount}"></td><td data-label="">${action}</td></tr>`;
    }).join('');
    grid.innerHTML = `<table class="units-table"><thead><tr><th>مورد</th><th>مبلغ برای ۱۰۰۰ متر (ریال)</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}

function collectExtras() {
    return Array.from(document.querySelectorAll('.extra-title-input')).map(input => {
        const amountInput = document.querySelector('.extra-amount-input[data-id="' + input.dataset.id + '"]');
        const raw = amountInput ? moneyDigits(amountInput.value) : '';
        return {
            id: input.dataset.id,
            title: input.value.trim(),
            builtin: input.dataset.builtin === '1',
            amount: raw === '' ? 0 : Number(raw)
        };
    });
}

function addExtraItem() {
    extraItems = collectExtras();
    extraItems.push({ id: 'custom-' + Date.now().toString(36), title: '', builtin: false });
    renderExtraItems();
}

async function saveExtras(extras) {
    const response = await fetch(`${API_URL}/api/yearly-charges`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ charges: collectYearlyCharges(), extras })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        alert(data.error || 'ذخیرهٔ مورد انجام نشد');
        return null;
    }
    extraItems = data.extras || [];
    renderExtraItems();
    return data;
}

async function persistExtraTitle() {
    const named = collectExtras().filter(item => item.builtin || item.title);
    if (!named.some(item => !item.builtin)) {
        extraItems = collectExtras();
        return;
    }
    await saveExtras(named);
}

async function removeExtraItem(id) {
    const previous = collectExtras();
    const next = previous.filter(item => item.id !== id);
    const saved = await saveExtras(next);
    if (!saved) {
        extraItems = previous;
        renderExtraItems();
    }
}

async function refreshDashboard() {
    await loadUnits();
    await loadPayments();
    await loadStatistics();
    displayUnits(units);
    displayPayments(payments);
    displayStatistics();
}

async function loadYearlyCharges() {
    const response = await fetch(`${API_URL}/api/yearly-charges`);
    const data = await response.json();
    renderYearlyCharges(data.charges || []);
    extraItems = data.extras || [];
    renderExtraItems();
}

function collectYearlyCharges() {
    return Array.from(document.querySelectorAll('.year-charge-input')).map(input => {
        const label = document.querySelector(`.year-label-input[data-year="${input.dataset.year}"]`);
        const unit = document.querySelector(`.year-unit-input[data-year="${input.dataset.year}"]`);
        const shown = document.querySelector(`.year-display-input[data-year="${input.dataset.year}"]`);
        return {
            year: Number(input.dataset.year),
            displayYear: shown ? shown.value.trim() : String(input.dataset.year),
            label: label ? label.value.trim() : 'شارژ',
            unitName: unit ? unit.value.trim() : '',
            amount: moneyDigits(input.value) === '' ? '' : Number(moneyDigits(input.value))
        };
    });
}

function addFutureChargeYear() {
    const charges = collectYearlyCharges();
    const highest = charges.reduce((max, item) => Math.max(max, item.year), 1405);
    const next = highest + 1;
    if (next > 1430) {
        alert('تا سال ۱۴۳۰ می‌توانید تعرفه اضافه کنید.');
        return;
    }
    charges.push({ year: next, displayYear: String(next), label: 'شارژ', unitName: '', amount: '' });
    renderYearlyCharges(charges);
}

async function removeFutureChargeYear(year) {
    year = Number(year);
    if (!(year > 1405)) return;
    if (!confirm('سال ' + year + ' کاملاً از تعرفه حذف شود؟ بدهی و تأیید پرداخت همین سال هم برداشته می‌شود.')) return;
    const charges = collectYearlyCharges().filter(item => item.year !== year);
    const response = await fetch(`${API_URL}/api/yearly-charges`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ charges, extras: collectExtras(), removeYears: [year] })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        alert(data.error || 'حذف نشد');
        return;
    }
    renderYearlyCharges(data.charges || []);
    extraItems = data.extras || [];
    renderExtraItems();
    await refreshDashboard();
}

async function saveYearlyCharges() {
    const charges = collectYearlyCharges();
    const response = await fetch(`${API_URL}/api/yearly-charges`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ charges, extras: collectExtras() })
    });
    const data = await response.json();
    if (!response.ok) {
        alert(data.error || 'ذخیره نشد');
        return;
    }
    renderYearlyCharges(data.charges || []);
    extraItems = data.extras || [];
    renderExtraItems();
    await refreshDashboard();
    alert('تعرفه ذخیره شد. شارژ سال ۱۴۰۵ و مبلغ موارد دیگر روی بدهی واحدها اعمال شد.');
}

function printYearlyCharges() {
    const rows = Array.from(document.querySelectorAll('.year-charge-input')).map(input => {
        const label = document.querySelector(`.year-label-input[data-year="${input.dataset.year}"]`);
        const unit = document.querySelector(`.year-unit-input[data-year="${input.dataset.year}"]`);
        const shown = document.querySelector(`.year-display-input[data-year="${input.dataset.year}"]`);
        const yearText = shown ? (shown.value.trim() || '—') : input.dataset.year;
        const title = (label && label.value.trim()) || '—';
        const unitName = (unit && unit.value.trim()) || '—';
        const amount = moneyDigits(input.value) === '' ? '—' : Number(moneyDigits(input.value)).toLocaleString('fa-IR') + ' ریال';
        return `<tr><td>${yearText}</td><td>${title}</td><td>${unitName}</td><td>${amount}</td></tr>`;
    }).join('');
    const frame = window.open('', '_blank');
    frame.document.write(`<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>تعرفه شارژ</title>
        <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;700&display=swap" rel="stylesheet">
        <style>body{font-family:Vazirmatn,Tahoma,sans-serif;padding:24px}h1{font-size:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:8px;text-align:right}th{background:#eef6f1}</style>
        </head><body><h1>تعرفه سال‌های خانه باغ قصر سبز</h1><table><thead><tr><th>سال</th><th>عنوان تعرفه</th><th>نام واحد</th><th>مبلغ</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
    frame.document.close();
    frame.focus();
    frame.print();
}

function logout() {
    if (confirm('آیا می‌خواهید خروج کنید؟')) {
        window.location.href = '/login.html';
    }
}

function showAddUnitForm() {
    document.getElementById('addUnitModal').style.display = 'block';
}

function hideAddUnitForm() {
    document.getElementById('addUnitModal').style.display = 'none';
}

function closeEditModal() {
    document.getElementById('editUnitModal').style.display = 'none';
}

async function handleAddUnit(e) {
    e.preventDefault();
    
    const unit = {
        unitNumber: document.getElementById('newUnitNumber').value,
        ownerName: document.getElementById('newOwnerName').value,
        phoneNumber: document.getElementById('newPhoneNumber').value,
        email: document.getElementById('newEmail').value,
        annualCharge: parseInt(moneyDigits(document.getElementById('newAnnualCharge').value), 10) || 0,
        balance: 0,
        lastPaymentDate: null
    };

    try {
        const response = await fetch(`${API_URL}/api/units`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(unit)
        });

        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            const created = (data && data.unit) ? data.unit : data;
            const newUnitId = created && created.id;
            if (typeof hideAddUnitForm === 'function') hideAddUnitForm();
            const addForm = document.getElementById('addUnitForm');
            if (addForm) addForm.reset();
            if (newUnitId) {
                window.location.href = 'unit-profile.html?id=' + encodeURIComponent(newUnitId);
                return;
            } else {
                alert('واحد با موفقیت افزوده شد، اما شناسهٔ آن دریافت نشد.');
                await loadUnits();
                displayUnits(units);
            }
        } else {
            alert((data && data.error) || 'خطا در افزودن واحد');
        }
    } catch (error) {
        alert('خطا در افزودن واحد');
    }
}

function editUnit(unitId) {
    const unit = units.find(u => u.id === unitId);
    if (unit) {
        document.getElementById('editUnitNumber').value = unit.unitNumber;
        document.getElementById('editOwnerName').value = unit.ownerName;
        document.getElementById('editPhoneNumber').value = unit.phoneNumber || '';
        document.getElementById('editEmail').value = unit.email || '';
        document.getElementById('editAnnualCharge').value = formatMoneyDots(unit.annualCharge || 0);
        document.getElementById('editUnitForm').dataset.unitId = unitId;
        document.getElementById('editUnitModal').style.display = 'block';
    }
}

async function handleEditUnit(e) {
    e.preventDefault();
    
    const unitId = document.getElementById('editUnitForm').dataset.unitId;
    const unit = {
        unitNumber: document.getElementById('editUnitNumber').value,
        ownerName: document.getElementById('editOwnerName').value,
        phoneNumber: document.getElementById('editPhoneNumber').value,
        email: document.getElementById('editEmail').value,
        annualCharge: parseInt(moneyDigits(document.getElementById('editAnnualCharge').value), 10) || 0
    };

    try {
        const response = await fetch(`${API_URL}/api/units/${unitId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(unit)
        });

        if (response.ok) {
            closeEditModal();
            await loadUnits();
            displayUnits(units);
            alert('واحد با موفقیت به‌روز شد');
        }
    } catch (error) {
        alert('خطا در ویرایش واحد');
    }
}

async function deleteUnit(unitId) {
    if (confirm('آیا مطمئن هستید؟')) {
        try {
            const response = await fetch(`${API_URL}/api/units/${unitId}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                await loadUnits();
                displayUnits(units);
                alert('واحد با موفقیت حذف شد');
            }
        } catch (error) {
            alert('خطا در حذف واحد');
        }
    }
}

function markDashSide(link) {
    document.querySelectorAll('#dashSide a').forEach(a => a.classList.toggle('on', a === link));
}
function printDashboard() {
    const tab = document.getElementById('statisticsTab');
    if (tab) tab.classList.add('active');
    document.body.classList.add('printing-dashboard');
    const prev = document.title;
    document.title = 'خانه باغ قصر سبز — داشبورد';
    const done = () => {
        document.body.classList.remove('printing-dashboard');
        document.title = prev;
    };
    window.addEventListener('afterprint', done, { once: true });
    window.print();
    setTimeout(done, 1500);
}

function csvCell(value) {
    return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
}
function downloadCsv(filename, rows) {
    const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}
function paymentTypeLabel(type) {
    if (type === 'annual' || type === 'monthly') return 'شارژ';
    if (type === 'penalty') return 'جریمه';
    if (type === 'water') return 'مصرف آب';
    return type || 'سایر';
}
function confirmedPaymentRows() {
    const list = (statistics && (statistics.confirmedPaymentsList || (statistics.recentPayments || []).filter(p => p.status === 'confirmed'))) || [];
    return [['واحد', 'مالک', 'مبلغ (ریال)', 'نوع', 'تاریخ', 'وضعیت']].concat(list.map(p => [
        p.unitNumber ?? '', p.ownerName || '', p.amount || 0, paymentTypeLabel(p.type), p.date || '', 'تأییدشده'
    ]));
}
function exportPaymentsExcel() {
    downloadCsv('پرداخت-های-تاییدشده.csv', confirmedPaymentRows());
}
function printUnitBalances() {
    const tab = document.getElementById('statisticsTab');
    if (tab) tab.classList.add('active');
    document.body.classList.add('printing-unit-bal');
    const prev = document.title;
    document.title = 'خانه باغ قصر سبز — مانده هر واحد';
    const done = () => {
        document.body.classList.remove('printing-unit-bal');
        document.title = prev;
    };
    window.addEventListener('afterprint', done, { once: true });
    window.print();
    setTimeout(done, 1500);
}
function exportUnitBalancesExcel() {
    const list = Array.isArray(units) ? units : [];
    const rows = [['واحد', 'متراژ', 'شارژ ۱۴۰۵', 'مانده جاری', 'سال‌های قبل', 'بستانکار', 'کل بدهی']];
    list.forEach(u => {
        const pos = moneyPos(u);
        rows.push([u.unitNumber || '', u.area || 0, u.annualCharge || 0, u.balance || 0, u.priorDue || 0, pos.credit || 0, pos.debt]);
    });
    downloadCsv('مانده-هر-واحد.csv', rows);
}
function exportDashboardExcel() {
    const s = statistics || {};
    const rows = [
        ['خانه باغ قصر سبز'],
        ['کل واحدها', s.totalUnits || 0],
        ['کل بدهی', s.totalBalance || 0],
        ['بستانکار تأییدشده', s.totalCredit || 0],
        ['شارژ سالانه', s.totalCharge || 0],
        ['تعرفه سال ۱۴۰۵', s.currentYearCharge || 0],
        ['پرداخت معلق (تعداد)', s.pendingPayments || 0],
        ['مبلغ معلق', s.pendingAmount || 0],
        [],
        ['وضعیت پرداخت'],
        ['مورد', 'پرداخت کرده', 'پرداخت نکرده', 'کل']
    ];
    (s.coverage || []).forEach(item => rows.push([item.title, item.paid, item.unpaid, item.total]));
    rows.push([]);
    rows.push(['پرداخت‌های تأییدشده']);
    confirmedPaymentRows().forEach(row => rows.push(row));
    downloadCsv('داشبورد-قصر-سبز.csv', rows);
}
