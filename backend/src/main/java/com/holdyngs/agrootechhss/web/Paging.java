package com.holdyngs.agrootechhss.web;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * Builds the {@link Pageable} for list endpoints from {@code ?page=&size=}.
 *
 * The sort order is fixed per endpoint (newest first, alphabetical, ...) rather than taken
 * from the query string, so a caller can't sort on an unmapped property and get a 500.
 */
public final class Paging {
    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 100;

    public static Pageable of(int page, int size, Sort sort) {
        int safeSize = Math.min(Math.max(size, 1), MAX_SIZE);
        return PageRequest.of(Math.max(page, 0), safeSize, sort);
    }

    private Paging() {}
}
