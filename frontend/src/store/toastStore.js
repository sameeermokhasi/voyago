import { create } from 'zustand'

let nextToastId = 1

export const useToastStore = create((set) => ({
  toasts: [],
  addToast: ({ type = 'info', title = '', message = '', duration = 4500 }) => {
    const id = nextToastId++
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, type, title, message, duration }],
    }))
    if (duration > 0) {
      setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
      }, duration)
    }
    return id
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  clearAll: () => set({ toasts: [] }),
}))

export const toast = {
  success: (message, title = 'Success', duration = 4500) =>
    useToastStore.getState().addToast({ type: 'success', title, message, duration }),
  error: (message, title = 'Something went wrong', duration = 6000) =>
    useToastStore.getState().addToast({ type: 'error', title, message, duration }),
  warning: (message, title = 'Notice', duration = 5000) =>
    useToastStore.getState().addToast({ type: 'warning', title, message, duration }),
  info: (message, title = 'Voyago', duration = 4500) =>
    useToastStore.getState().addToast({ type: 'info', title, message, duration }),
}
