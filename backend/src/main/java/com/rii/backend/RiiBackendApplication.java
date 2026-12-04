package com.rii.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

// UserDetailsServiceAutoConfiguration is excluded so Spring does not create (and log) a default
// in-memory user. Real authentication arrives in Phase 7.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
public class RiiBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(RiiBackendApplication.class, args);
    }
}
