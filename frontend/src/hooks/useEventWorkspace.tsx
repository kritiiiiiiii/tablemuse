import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiClientError } from "../services/api";
import type {
  ArrangementItem,
  AssignmentItem,
  EventItem,
  GuestItem,
  ScoringWeightsInput,
  TableItem,
  ValidationReport,
} from "../types/seating";

const ACTIVE_EVENT_STORAGE_KEY = "tablemuse_active_event_id";

export interface ToastMessage {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
}

interface WorkspaceContextValue {
  events: EventItem[];
  activeEvent: EventItem | null;
  guests: GuestItem[];
  tables: TableItem[];
  arrangements: ArrangementItem[];
  assignments: AssignmentItem[];
  validation: ValidationReport | null;
  loadingEvents: boolean;
  loadingWorkspace: boolean;
  busyAction: string | null;
  errorBanner: string | null;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
  pushToast: (kind: ToastMessage["kind"], text: string) => void;
  clearError: () => void;
  selectEvent: (eventId: string | null) => void;
  refreshEvents: (preferEventId?: string) => Promise<void>;
  refreshWorkspace: (eventId?: string) => Promise<void>;
  runGenerate: (weights?: ScoringWeightsInput) => Promise<boolean>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function formatApiError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "An unexpected error occurred.";
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [activeEventId, setActiveEventId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_EVENT_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [guests, setGuests] = useState<GuestItem[]>([]);
  const [tables, setTables] = useState<TableItem[]>([]);
  const [arrangements, setArrangements] = useState<ArrangementItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [validation, setValidation] = useState<ValidationReport | null>(null);

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((kind: ToastMessage["kind"], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearError = useCallback(() => setErrorBanner(null), []);

  const selectEvent = useCallback((eventId: string | null) => {
    setActiveEventId(eventId);
    try {
      if (eventId) {
        localStorage.setItem(ACTIVE_EVENT_STORAGE_KEY, eventId);
      } else {
        localStorage.removeItem(ACTIVE_EVENT_STORAGE_KEY);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  const refreshWorkspace = useCallback(
    async (explicitId?: string) => {
      const targetId = explicitId ?? activeEventId;
      if (!targetId) {
        setGuests([]);
        setTables([]);
        setArrangements([]);
        setAssignments([]);
        setValidation(null);
        return;
      }

      setLoadingWorkspace(true);
      setErrorBanner(null);
      try {
        const [ev, gList, tList, arrList] = await Promise.all([
          api.getEvent(targetId),
          api.listGuests(targetId),
          api.listTables(targetId),
          api.listArrangements(targetId),
        ]);
        setEvents((prev) => {
          const exists = prev.some((item) => item.event_id === ev.event_id);
          return exists
            ? prev.map((item) => (item.event_id === ev.event_id ? ev : item))
            : [...prev, ev];
        });
        setGuests(gList);
        setTables(tList);
        setArrangements(arrList);

        if (ev.active_arrangement_id) {
          const [assignList, valReport] = await Promise.all([
            api.getAssignments(targetId, ev.active_arrangement_id),
            api.validateArrangement(targetId, ev.active_arrangement_id),
          ]);
          setAssignments(assignList);
          setValidation(valReport);
        } else {
          setAssignments([]);
          setValidation(null);
        }
      } catch (err) {
        setErrorBanner(formatApiError(err));
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [activeEventId]
  );

  const refreshEvents = useCallback(
    async (preferEventId?: string) => {
      setLoadingEvents(true);
      try {
        const list = await api.listEvents();
        setEvents(list);
        const preferred = preferEventId ?? activeEventId;
        if (preferred && list.some((e) => e.event_id === preferred)) {
          selectEvent(preferred);
        } else if (list.length > 0) {
          selectEvent(list[0].event_id);
        } else {
          selectEvent(null);
        }
      } catch (err) {
        setErrorBanner(formatApiError(err));
      } finally {
        setLoadingEvents(false);
      }
    },
    [activeEventId, selectEvent]
  );

  const didInitRef = useRef(false);

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    void refreshEvents();
  }, [refreshEvents]);

  useEffect(() => {
    if (activeEventId) {
      void refreshWorkspace(activeEventId);
    } else {
      setGuests([]);
      setTables([]);
      setArrangements([]);
      setAssignments([]);
      setValidation(null);
    }
  }, [activeEventId, refreshWorkspace]);

  const activeEvent = useMemo(
    () => events.find((e) => e.event_id === activeEventId) ?? null,
    [events, activeEventId]
  );

  const runGenerate = useCallback(
    async (weights?: ScoringWeightsInput): Promise<boolean> => {
      if (!activeEventId) return false;
      setBusyAction("Generating optimal seating...");
      setErrorBanner(null);
      try {
        const res = await api.generateSeating(activeEventId, weights);
        await refreshWorkspace(activeEventId);
        pushToast(
          "success",
          `Generated ${res.arrangement_id} (v${res.version}) — Score ${res.preference_score}/100, ${res.assigned_guests}/${res.total_guests} seated.`
        );
        return true;
      } catch (err) {
        const msg = formatApiError(err);
        setErrorBanner(msg);
        pushToast("error", msg);
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [activeEventId, pushToast, refreshWorkspace]
  );

  const value: WorkspaceContextValue = {
    events,
    activeEvent,
    guests,
    tables,
    arrangements,
    assignments,
    validation,
    loadingEvents,
    loadingWorkspace,
    busyAction,
    errorBanner,
    toasts,
    dismissToast,
    pushToast,
    clearError,
    selectEvent,
    refreshEvents,
    refreshWorkspace,
    runGenerate,
  };

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
