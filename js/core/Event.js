// Simple pub/sub event bus for decoupling game systems
export class Event {
    constructor() {
        this.listeners = {};
    }

    on(name, fn) {
        if (!this.listeners[name]) this.listeners[name] = [];
        this.listeners[name].push(fn);
    }

    off(name, fn) {
        const arr = this.listeners[name];
        if (arr) {
            const i = arr.indexOf(fn);
            if (i >= 0) arr.splice(i, 1);
        }
    }

    emit(name, ...args) {
        const arr = this.listeners[name];
        if (arr) {
            for (const fn of arr) fn(...args);
        }
    }
}
