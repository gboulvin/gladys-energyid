# EnergyID

Send your energy readings (power, consumption, solar production...) from Gladys to [EnergyID](https://energyid.eu), the Belgian energy monitoring platform. It does what the Home Assistant EnergyID integration does: readings are pushed to the cloud, in batches.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **EnergyID** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

1. In your EnergyID portal, create a **provisioning key** and its **secret**.
2. In the **Configuration** tab, enter both (stored as secrets), then save.
3. Click **Test the connection**. The first time, EnergyID asks you to _claim_ the device: open the link shown, enter the code, and attach Gladys to the right record (house). Click the button again: the status turns to _Connected_.

Optional fields: device identifier and name (changing the identifier means claiming again), and the upload interval (60 s by default; EnergyID can impose its own).

## Usage

The **EnergyID** device (add it from the Discovery tab) shows whether Gladys is connected, how many readings were sent and how many are waiting.

Gladys integrations can only read their own devices, so you choose what is sent with scenes (below). Readings are kept in memory while EnergyID is unreachable or the device is not claimed (5000 at most), and sent as soon as possible. Data is stored in the **cloud**: an internet connection is needed. The service is not restricted to a country.

## Scenes and dashboards

- **Trigger "EnergyID device to claim"**: EnergyID waits for the claim. Variables: claim link and code.
- **Trigger "EnergyID upload failed"**: credentials refused or network error; filter by cause. Variables: cause and message. Fired once per outage.
- **Action "Send a reading to EnergyID"**: a _metric key_ (letters, digits, underscores, like `total_active_power`) and a _value_ (a number or a scene variable). Typical scene: trigger "a power sensor changes", action with the new value. Outputs: key, value and readings waiting. Tick _Send immediately_ to skip the interval.
- **Action "Upload to EnergyID now"**: outputs whether the upload succeeded and how many readings still wait.
- **Widget "EnergyID status"**: connection, upload interval, record, claim code when needed, readings sent and waiting, and an _Upload now_ button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-energyid/issues).
