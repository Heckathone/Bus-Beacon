# Journey map bus visibility and route tracking fix

- Journey options now include every simulated vehicle assigned to a route serving the selected pickup and destination, not only vehicles already marked APPROACHING, ARRIVING, or AT_STATION.
- This makes buses farther along the route visible on the map; the existing station status and ETA remain available to explain how close each vehicle is to the pickup.
- Each route card now has an explicit **Track route** action. Selecting it navigates to the map and highlights the selected route segment.
- When no simulated vehicle is assigned to a route, the UI says so clearly while keeping the route itself selectable and viewable.
- Vehicle locations remain simulated GPS positions. No actual WBTC live telemetry is implied.
