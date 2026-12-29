(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.StudyLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "study-tracker.v1";
  const VALID_STATUSES = ["todo", "review", "done"];
  const STATUS_LABELS = {
    todo: "В работе",
    review: "На проверке",
    done: "Сдано"
  };
  const URGENCY_LABELS = {
    overdue: "Просрочено",
    urgent: "Срочно (<= 3 дн.)",
    week: "На неделе (4–7 дн.)",
    normal: "В запасе",
    done: "Сдано"
  };

  function isValidDateString(str) {
    if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return false;
    }
    const parts = str.split("-").map(Number);
    const y = parts[0], m = parts[1], d = parts[2];
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }

  function toUtcDayNumber(dateStr) {
    const parts = dateStr.split("-").map(Number);
    return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
  }

  function todayDateString(nowDate) {
    const d = nowDate instanceof Date ? nowDate : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function parseWeight(raw) {
    if (typeof raw === "number") {
      if (!Number.isFinite(raw)) return NaN;
      return raw;
    }
    const s = String(raw == null ? "" : raw).trim().replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }

  function validateTaskInput(input) {
    const title = String(input && input.title != null ? input.title : "").trim();
    const subject = String(input && input.subject != null ? input.subject : "").trim();
    const dueDate = String(input && input.dueDate != null ? input.dueDate : "").trim();
    const status = String(input && input.status != null ? input.status : "todo").trim();
    const weight = parseWeight(input ? input.weight : "");

    if (!title) {
      return { ok: false, error: "Введите название задания." };
    }
    if (title.length > 120) {
      return { ok: false, error: "Название не должно превышать 120 символов." };
    }
    if (!subject) {
      return { ok: false, error: "Укажите предмет." };
    }
    if (subject.length > 60) {
      return { ok: false, error: "Название предмета не должно превышать 60 символов." };
    }
    if (!isValidDateString(dueDate)) {
      return { ok: false, error: "Укажите корректную дату сдачи в формате ГГГГ-ММ-ДД." };
    }
    if (!Number.isFinite(weight) || weight < 1 || weight > 100) {
      return { ok: false, error: "Вес задания должен быть числом от 1 до 100 баллов." };
    }
    if (!VALID_STATUSES.includes(status)) {
      return { ok: false, error: "Недопустимый статус задания." };
    }

    return {
      ok: true,
      task: {
        id:
          input && typeof input.id === "string" && input.id.trim()
            ? input.id.trim()
            : "t_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        title: title,
        subject: subject,
        dueDate: dueDate,
        weight: Math.round(weight * 100) / 100,
        status: status
      }
    };
  }

  function getDaysLeft(dueDate, todayStr) {
    const ref = isValidDateString(todayStr) ? todayStr : todayDateString();
    if (!isValidDateString(dueDate)) return 0;
    return toUtcDayNumber(dueDate) - toUtcDayNumber(ref);
  }

  function getUrgency(task, todayStr) {
    if (!task || task.status === "done") return "done";
    const diff = getDaysLeft(task.dueDate, todayStr);
    if (diff < 0) return "overdue";
    if (diff <= 3) return "urgent";
    if (diff <= 7) return "week";
    return "normal";
  }

  function sortTasks(tasks, todayStr) {
    const list = Array.isArray(tasks) ? tasks.slice() : [];
    const ref = isValidDateString(todayStr) ? todayStr : todayDateString();
    return list.sort(function (a, b) {
      const aDone = a.status === "done" ? 1 : 0;
      const bDone = b.status === "done" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      const aOver = aDone === 0 && getDaysLeft(a.dueDate, ref) < 0 ? 0 : 1;
      const bOver = bDone === 0 && getDaysLeft(b.dueDate, ref) < 0 ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;

      if (a.dueDate !== b.dueDate) {
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      return a.title.localeCompare(b.title, "ru");
    });
  }

  function computeSummary(tasks, todayStr) {
    const list = Array.isArray(tasks) ? tasks : [];
    const ref = isValidDateString(todayStr) ? todayStr : todayDateString();
    let totalWeight = 0;
    let doneWeight = 0;
    let overdueCount = 0;
    let dueSoon7Count = 0;
    let doneCount = 0;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const w = Number(t.weight) || 0;
      totalWeight += w;
      if (t.status === "done") {
        doneWeight += w;
        doneCount += 1;
      } else {
        const diff = getDaysLeft(t.dueDate, ref);
        if (diff < 0) {
          overdueCount += 1;
        } else if (diff <= 7) {
          dueSoon7Count += 1;
        }
      }
    }

    const progressPercent =
      totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : 0;

    return {
      totalCount: list.length,
      doneCount: doneCount,
      overdueCount: overdueCount,
      dueSoon7Count: dueSoon7Count,
      totalWeight: Math.round(totalWeight * 100) / 100,
      doneWeight: Math.round(doneWeight * 100) / 100,
      progressPercent: progressPercent
    };
  }

  function getSubjects(tasks) {
    const list = Array.isArray(tasks) ? tasks : [];
    const set = new Set();
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].subject) set.add(list[i].subject);
    }
    return Array.from(set).sort(function (a, b) {
      return a.localeCompare(b, "ru");
    });
  }

  function filterTasks(tasks, opts) {
    const list = Array.isArray(tasks) ? tasks : [];
    const subject = opts && opts.subject ? opts.subject : "all";
    const status = opts && opts.status ? opts.status : "all";
    const query = opts && typeof opts.query === "string" ? opts.query.trim().toLowerCase() : "";
    return list.filter(function (t) {
      if (subject !== "all" && t.subject !== subject) return false;
      if (status !== "all" && t.status !== status) return false;
      if (query) {
        const titleHit = String(t.title || "").toLowerCase().indexOf(query) !== -1;
        const subjectHit = String(t.subject || "").toLowerCase().indexOf(query) !== -1;
        if (!titleHit && !subjectHit) return false;
      }
      return true;
    });
  }

  function summarizeBySubject(tasks, todayStr) {
    const list = Array.isArray(tasks) ? tasks : [];
    const ref = isValidDateString(todayStr) ? todayStr : todayDateString();
    return getSubjects(list)
      .map(function (subject) {
        const s = computeSummary(filterTasks(list, { subject: subject }), ref);
        return {
          subject: subject,
          totalCount: s.totalCount,
          doneCount: s.doneCount,
          overdueCount: s.overdueCount,
          totalWeight: s.totalWeight,
          doneWeight: s.doneWeight,
          progressPercent: s.progressPercent,
          atRisk: s.overdueCount > 0
        };
      })
      .sort(function (a, b) {
        if (a.atRisk !== b.atRisk) return a.atRisk ? -1 : 1;
        return a.subject.localeCompare(b.subject, "ru");
      });
  }

  function nextStatus(status) {
    if (status === "todo") return "review";
    if (status === "review") return "done";
    return "todo";
  }

  function parseStoredTasks(rawJson) {
    if (!rawJson) return [];
    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed)) return [];
      const clean = [];
      for (let i = 0; i < parsed.length; i++) {
        const res = validateTaskInput(parsed[i]);
        if (res.ok) clean.push(res.task);
      }
      return clean;
    } catch (_err) {
      return [];
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    VALID_STATUSES: VALID_STATUSES,
    STATUS_LABELS: STATUS_LABELS,
    URGENCY_LABELS: URGENCY_LABELS,
    isValidDateString: isValidDateString,
    todayDateString: todayDateString,
    parseWeight: parseWeight,
    validateTaskInput: validateTaskInput,
    getDaysLeft: getDaysLeft,
    getUrgency: getUrgency,
    sortTasks: sortTasks,
    computeSummary: computeSummary,
    getSubjects: getSubjects,
    filterTasks: filterTasks,
    summarizeBySubject: summarizeBySubject,
    nextStatus: nextStatus,
    parseStoredTasks: parseStoredTasks
  };
});
