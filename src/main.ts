import { App, Plugin } from "obsidian";
import { IPlaceExtensionSettings, IPlacesExtensionHostSettings } from "places-shared/settings";
import { IPlacePluginExtension, IPlacePluginExtensionExports, registerPlaceExtensionLifecycle, PLACES_EXTENSION_API_VERSION, type ExtensionSettingsGroup } from "places-shared/obsidian/services";
import { scalarToString, configureRequestLogging } from "places-shared/utils";
import { LeafletMapBlockProcessor } from "./LeafletMapBlockProcessor";
import { DEFAULT_LEAFLET_TILE_STYLE, LEAFLET_TILE_STYLES } from "./TileLayerStyles";
import "./styles.css";

export default class LeafletPluginExtension extends Plugin implements IPlacePluginExtension {
  readonly settingsDefaults = DEFAULT_SETTINGS;
  override onload() {
    registerPlaceExtensionLifecycle(this);
  }

  getPlaceExports(app: App, extensionSettings: IPlaceExtensionSettings, mainSettings: IPlacesExtensionHostSettings): IPlacePluginExtensionExports {
    configureRequestLogging(mainSettings.developerMode);

    const userAgent = `${this.manifest.id}/${this.manifest.version} (+${this.manifest.authorUrl ?? 'https://obsidian.md'})`;
    const mapBlockProcessor = new LeafletMapBlockProcessor(app, extensionSettings, mainSettings.units, mainSettings.developerMode, userAgent);

    return {
      apiVersion: PLACES_EXTENSION_API_VERSION,
      providers: [
        {
          name: "leaflet",
          mapDefaults: { style: extensionSettings.defaultStyle },
          styles: Object.keys(LEAFLET_TILE_STYLES),
          features: {
            raster: true,
            tileCache: true
          },
          map: mapBlockProcessor
        }
      ],
      settingsGroup: this.settingsGroup(extensionSettings)
    };
  }

  private settingsGroup(settings: IPlaceExtensionSettings): ExtensionSettingsGroup {
    return {
      heading: "Leaflet map",
      icon: "leaf",
      displayValue: () => settings.defaultStyle === "custom" ? "Custom tiles" : (LEAFLET_TILE_STYLES[settings.defaultStyle]?.name ?? "OpenStreetMap"),
      getValue: key => key === "retina" ? settings[key] === "true" : settings[key],
      reloadOn: ["defaultStyle", "tileLayerUrl", "tileLayerAttribution", "retina"],
      items: [
        {
          name: "Default map style",
          desc: "Base layer for new maps.",
          control: {
            type: "dropdown",
            key: "defaultStyle",
            options: Object.fromEntries(Object.entries(LEAFLET_TILE_STYLES).map(([key, style]) => [key, style.requiresApiKey ? `${style.name} (API key required)` : style.name])),
          },
        },
        {
          name: "XYZ raster tile provider URL",
          desc: "Supports {z}, {x}, {y}, and {s}.",
          visible: () => settings.defaultStyle === "custom",
          control: { type: "text", key: "tileLayerUrl" },
        },
        {
          name: "Raster tile provider attribution",
          visible: () => settings.defaultStyle === "custom",
          control: { type: "text", key: "tileLayerAttribution" },
        },
        {
          name: "High-resolution tiles",
          desc: "Request four tiles per map tile on high-density screens.",
          visible: () => settings.defaultStyle === "custom",
          control: { type: "toggle", key: "retina" },
        },
      ],
      setValue: (key, value) => {
        const text = scalarToString(value);

        settings[key] = text;

        if (key === "defaultStyle" && text !== "custom" && LEAFLET_TILE_STYLES[text]) {
          settings.tileLayerUrl = LEAFLET_TILE_STYLES[text].url;
          settings.tileLayerAttribution = LEAFLET_TILE_STYLES[text].attribution;
        }
      },
      updateOn: ["defaultStyle"],
    };
  }
}

const DEFAULT_SETTINGS: IPlaceExtensionSettings = {
  tileLayerUrl: LEAFLET_TILE_STYLES[DEFAULT_LEAFLET_TILE_STYLE].url,
  tileLayerAttribution: LEAFLET_TILE_STYLES[DEFAULT_LEAFLET_TILE_STYLE].attribution,
  defaultStyle: DEFAULT_LEAFLET_TILE_STYLE
};
