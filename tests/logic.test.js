"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const L = require("../logic.js");

const TODAY = "2026-12-29";

describe("1. Пустое состояние (SPEC: Края -> Пусто)", () => {
  it("возвращает 0%, 0 из 0 баллов и нулевые счётчики без NaN", () => {
    const s = L.computeSummary([], TODAY);
    assert.strictEqual(s.progressPercent, 0);
    assert.strictEqual(s.totalWeight, 0);
    assert.strictEqual(s.doneWeight, 0);
    assert.strictEqual(s.totalCount, 0);
    assert.strictEqual(s.doneCount, 0);
    assert.strictEqual(s.overdueCount, 0);
    assert.strictEqual(s.dueSoon7Count, 0);
  });
});

describe("2. Взвешенный прогресс и сводка (ручной расчёт на двух разных наборах чисел)", () => {
  it("контрольный пример SPEC: 30 (просрочено) + 20 (сдано) + 50 (сдано) = 70% (70 из 100), overdue=1, dueSoon7=0", () => {
    const tasks = [
      { id: "1", title: "Лаба 1: Графы", subject: "Алгоритмы", dueDate: "2026-12-27", weight: 30, status: "todo" },
      { id: "2", title: "ДЗ 4: Потоки", subject: "ОС", dueDate: "2027-01-02", weight: 20, status: "done" },
      { id: "3", title: "Курсовая", subject: "Базы данных", dueDate: "2027-01-10", weight: 50, status: "done" }
    ];
    const s = L.computeSummary(tasks, TODAY);
    assert.strictEqual(s.totalWeight, 100);
    assert.strictEqual(s.doneWeight, 70);
    assert.strictEqual(s.progressPercent, 70);
    assert.strictEqual(s.overdueCount, 1);
    assert.strictEqual(s.dueSoon7Count, 0);
    assert.strictEqual(s.totalCount, 3);
    assert.strictEqual(s.doneCount, 2);
  });

  it("изменённые значения (проверка без подгонки): 15 (сдано) + 25 (+2д todo) + 10 (+6д todo) = 30% (15 из 50), overdue=0, dueSoon7=2", () => {
    const tasks = [
      { id: "a", title: "Тест по SQL", subject: "Базы данных", dueDate: "2026-12-20", weight: 15, status: "done" },
      { id: "b", title: "Лаба 2: Деревья", subject: "Алгоритмы", dueDate: "2026-12-31", weight: 25, status: "todo" },
      { id: "c", title: "Реферат", subject: "Сети", dueDate: "2027-01-04", weight: 10, status: "todo" }
    ];
    const s = L.computeSummary(tasks, TODAY);
    assert.strictEqual(s.totalWeight, 50);
    assert.strictEqual(s.doneWeight, 15);
    assert.strictEqual(s.progressPercent, 30);
    assert.strictEqual(s.overdueCount, 0);
    assert.strictEqual(s.dueSoon7Count, 2);
  });
});

describe("3. Расчёт срочности от фиксированной даты 2026-12-29", () => {
  it("верно определяет overdue (<0), urgent (0..3), week (4..7), normal (>7) и done", () => {
    assert.strictEqual(L.getUrgency({ dueDate: "2026-12-28", status: "todo" }, TODAY), "overdue");
    assert.strictEqual(L.getUrgency({ dueDate: "2026-12-29", status: "todo" }, TODAY), "urgent");
    assert.strictEqual(L.getUrgency({ dueDate: "2027-01-01", status: "todo" }, TODAY), "urgent");
    assert.strictEqual(L.getUrgency({ dueDate: "2027-01-02", status: "todo" }, TODAY), "week");
    assert.strictEqual(L.getUrgency({ dueDate: "2027-01-05", status: "todo" }, TODAY), "week");
    assert.strictEqual(L.getUrgency({ dueDate: "2027-01-06", status: "todo" }, TODAY), "normal");
    assert.strictEqual(L.getUrgency({ dueDate: "2026-12-01", status: "done" }, TODAY), "done");
  });
});

describe("4. Сортировка списка", () => {
  it("ставит просроченные выше ближайших активных, а сданные внизу", () => {
    const tasks = [
      { id: "1", title: "Сданная", subject: "ОС", dueDate: "2026-12-20", weight: 20, status: "done" },
      { id: "2", title: "Через 5 дней", subject: "ОС", dueDate: "2027-01-03", weight: 20, status: "todo" },
      { id: "3", title: "Просроченная", subject: "Алгоритмы", dueDate: "2026-12-27", weight: 30, status: "todo" }
    ];
    const sorted = L.sortTasks(tasks, TODAY);
    assert.deepStrictEqual(sorted.map(t => t.title), ["Просроченная", "Через 5 дней", "Сданная"]);
  });

  it("сортирует задания с одинаковым сроком по алфавиту названия", () => {
    const tasks = [
      { id: "1", title: "Языки", subject: "А", dueDate: "2027-01-05", weight: 10, status: "todo" },
      { id: "2", title: "Алгоритмы", subject: "А", dueDate: "2027-01-05", weight: 10, status: "todo" },
      { id: "3", title: "Базы данных", subject: "А", dueDate: "2027-01-05", weight: 10, status: "todo" }
    ];
    const sorted = L.sortTasks(tasks, TODAY);
    assert.deepStrictEqual(sorted.map(t => t.title), ["Алгоритмы", "Базы данных", "Языки"]);
  });
});

describe("5. Валидация ввода и защита краёв", () => {
  it("отклоняет пустое название, > 120 символов, вес 0, вес 150, текст 'абв' и дату '2026-02-30'", () => {
    assert.strictEqual(L.validateTaskInput({ title: "", subject: "ОС", dueDate: "2027-01-05", weight: 10, status: "todo" }).ok, false);
    assert.strictEqual(L.validateTaskInput({ title: "А".repeat(121), subject: "ОС", dueDate: "2027-01-05", weight: 10, status: "todo" }).ok, false);
    assert.strictEqual(L.validateTaskInput({ title: "Лаба", subject: "ОС", dueDate: "2027-01-05", weight: 0, status: "todo" }).ok, false);
    assert.strictEqual(L.validateTaskInput({ title: "Лаба", subject: "ОС", dueDate: "2027-01-05", weight: 150, status: "todo" }).ok, false);
    assert.strictEqual(L.validateTaskInput({ title: "Лаба", subject: "ОС", dueDate: "2027-01-05", weight: "абв", status: "todo" }).ok, false);
    assert.strictEqual(L.validateTaskInput({ title: "Лаба", subject: "ОС", dueDate: "2026-02-30", weight: 10, status: "todo" }).ok, false);
  });

  it("сохраняет строку с HTML-тегами '<b>тест</b>' буквально как текст и безопасно разбирает битый JSON", () => {
    const res = L.validateTaskInput({ title: "<b>тест</b>", subject: "ОС", dueDate: "2027-01-05", weight: 10, status: "todo" });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.task.title, "<b>тест</b>");
    assert.deepStrictEqual(L.parseStoredTasks("{broken json"), []);
    assert.deepStrictEqual(L.parseStoredTasks("{\"not\":\"array\"}"), []);
  });
});

describe("6. Фильтрация и нагрузка 1 000 записей", () => {
  it("фильтрует по предмету и статусу", () => {
    const tasks = [
      { id: "1", title: "Л1", subject: "Алгоритмы", dueDate: "2027-01-02", weight: 20, status: "todo" },
      { id: "2", title: "Л2", subject: "ОС", dueDate: "2027-01-03", weight: 30, status: "done" }
    ];
    assert.strictEqual(L.filterTasks(tasks, { subject: "Алгоритмы", status: "all" }).length, 1);
    assert.strictEqual(L.filterTasks(tasks, { subject: "all", status: "done" }).length, 1);
    assert.strictEqual(L.filterTasks(tasks, { subject: "ОС", status: "todo" }).length, 0);
  });

  it("ищет без учёта регистра по названию и предмету, игнорирует пробелы по краям", () => {
    const tasks = [
      { id: "1", title: "Лаба 1: Графы", subject: "Алгоритмы", dueDate: "2027-01-02", weight: 20, status: "todo" },
      { id: "2", title: "ДЗ 4: Потоки", subject: "Операционные системы", dueDate: "2027-01-03", weight: 30, status: "done" }
    ];
    assert.strictEqual(L.filterTasks(tasks, { query: "  графы " }).length, 1);
    assert.strictEqual(L.filterTasks(tasks, { query: "СИСТЕМЫ" }).length, 1);
    assert.strictEqual(L.filterTasks(tasks, { query: "Графы Алгоритмы" }).length, 0);
    assert.strictEqual(L.filterTasks(tasks, { query: "несуществующее" }).length, 0);
    assert.strictEqual(L.filterTasks(tasks, { query: "   " }).length, 2);
  });

  it("обрабатывает 1 000 заданий быстрее 200 мс", () => {
    const tasks = [];
    for (let i = 0; i < 1000; i++) {
      tasks.push({
        id: "t_" + i,
        title: "Лаба " + i,
        subject: i % 2 === 0 ? "Алгоритмы" : "ОС",
        dueDate: i % 5 === 0 ? "2026-12-25" : "2027-01-04",
        weight: 10,
        status: i % 4 === 0 ? "done" : "todo"
      });
    }
    const t0 = performance.now();
    const sorted = L.sortTasks(tasks, TODAY);
    const summary = L.computeSummary(sorted, TODAY);
    const filtered = L.filterTasks(sorted, { subject: "Алгоритмы", status: "all" });
    const elapsed = performance.now() - t0;
    assert.strictEqual(summary.totalCount, 1000);
    assert.strictEqual(filtered.length, 500);
    assert.ok(elapsed < 200, "Ожидалось < 200 мс, получилось " + elapsed.toFixed(1) + " мс");
  });
});

describe("7. Сводка прогресса по предметам (Урок 12 — цель summarizeBySubject)", () => {
  it("возвращает пустой массив для пустого списка", () => {
    assert.strictEqual(typeof L.summarizeBySubject, "function");
    assert.deepStrictEqual(L.summarizeBySubject([], TODAY), []);
  });

  it("считает проценты и флаг риска atRisk по каждому предмету, ставя предметы с риском выше", () => {
    const tasks = [
      { id: "1", title: "Лаба 1", subject: "Алгоритмы", dueDate: "2026-12-27", weight: 30, status: "todo" },
      { id: "2", title: "Лаба 2", subject: "Алгоритмы", dueDate: "2026-12-20", weight: 20, status: "done" },
      { id: "3", title: "ДЗ 1", subject: "ОС", dueDate: "2027-01-05", weight: 50, status: "done" }
    ];
    const rows = L.summarizeBySubject(tasks, TODAY);
    assert.strictEqual(rows.length, 2);
    // Алгоритмы: 20 из 50 = 40%, просрочено 1 -> atRisk = true (идёт первым)
    assert.strictEqual(rows[0].subject, "Алгоритмы");
    assert.strictEqual(rows[0].totalCount, 2);
    assert.strictEqual(rows[0].doneCount, 1);
    assert.strictEqual(rows[0].overdueCount, 1);
    assert.strictEqual(rows[0].totalWeight, 50);
    assert.strictEqual(rows[0].doneWeight, 20);
    assert.strictEqual(rows[0].progressPercent, 40);
    assert.strictEqual(rows[0].atRisk, true);
    // ОС: 50 из 50 = 100%, просрочено 0 -> atRisk = false
    assert.strictEqual(rows[1].subject, "ОС");
    assert.strictEqual(rows[1].progressPercent, 100);
    assert.strictEqual(rows[1].atRisk, false);
  });
});
