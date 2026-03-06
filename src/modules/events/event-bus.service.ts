import EventEmitter from "node:events";

export class EventBusService {
    private readonly emitter = new EventEmitter();

    emit(event: string, data?: any) {
        this.emitter.emit(event, data);
    }

    on(event: string, listener: (data?: any) => void) {
        this.emitter.on(event, listener);
    }
}