package com.holdyngs.agrootechhss.config;

import org.locationtech.jts.geom.*;
import java.util.List;

public final class GeoUtil {
    private static final GeometryFactory GF = new GeometryFactory(new PrecisionModel(), 4326);

    /** Build a closed WGS84 polygon from an ordered list of [lng, lat] pairs. */
    public static Polygon polygon(List<double[]> ring) {
        int n = ring.size();
        boolean closed = n > 0 && ring.get(0)[0] == ring.get(n - 1)[0] && ring.get(0)[1] == ring.get(n - 1)[1];
        int size = closed ? n : n + 1;
        Coordinate[] coords = new Coordinate[size];
        for (int i = 0; i < n; i++) coords[i] = new Coordinate(ring.get(i)[0], ring.get(i)[1]);
        if (!closed) coords[n] = new Coordinate(ring.get(0)[0], ring.get(0)[1]);
        Polygon p = GF.createPolygon(coords);
        p.setSRID(4326);
        return p;
    }

    /** Minimal GeoJSON Polygon string for the worker payload / map display. */
    public static String toGeoJson(Polygon p) {
        StringBuilder sb = new StringBuilder("{\"type\":\"Polygon\",\"coordinates\":[[");
        Coordinate[] cs = p.getCoordinates();
        for (int i = 0; i < cs.length; i++) {
            if (i > 0) sb.append(',');
            sb.append('[').append(cs[i].x).append(',').append(cs[i].y).append(']');
        }
        return sb.append("]]}").toString();
    }

    private GeoUtil() {}
}
