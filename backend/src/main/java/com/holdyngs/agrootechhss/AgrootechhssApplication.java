package com.holdyngs.agrootechhss;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

@SpringBootApplication
@EnableAsync            // transactional email is sent off the request thread (MailService)
public class AgrootechhssApplication {
    public static void main(String[] args) {
        SpringApplication.run(AgrootechhssApplication.class, args);
    }
}
