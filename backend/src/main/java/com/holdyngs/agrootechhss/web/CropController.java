package com.holdyngs.agrootechhss.web;

import com.holdyngs.agrootechhss.dto.Dtos.CropView;
import com.holdyngs.agrootechhss.service.AdminService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Public crop catalogue for the customer's crop picker (web and mobile). Unpaged on
 * purpose: it's a short reference list rendered as choice chips, not a list view.
 */
@RestController
public class CropController {
    private final AdminService admin;

    public CropController(AdminService admin) { this.admin = admin; }

    @GetMapping("/api/crops")
    public List<CropView> crops() { return admin.catalogue(); }
}
