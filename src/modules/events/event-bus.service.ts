import EventEmitter from "node:events";
import { guardListener } from "../../../helper/safe_listener.js";

export class EventBusService {
    private readonly emitter = new EventEmitter();

    emit(event: string, data?: any) {
        this.emitter.emit(event, data);
    }

    // A failing listener is logged with its event name and affects nobody else. Async
    // listeners must return their promise so the failure can be caught here.
    on(event: string, listener: (data?: any) => unknown) {
        this.emitter.on(
            event,
            guardListener(listener, (err: unknown) =>
                console.error(`Event listener for ${event} failed`, err),
            ),
        );
    }
}