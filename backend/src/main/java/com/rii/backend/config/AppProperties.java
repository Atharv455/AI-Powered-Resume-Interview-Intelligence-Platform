package com.rii.backend.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * All deployment-specific configuration. Values come from environment variables (see application.yml);
 * the application fails fast at startup when a required value is missing or invalid.
 */
@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @NotBlank @Pattern(regexp = "local|free|aws|test") String env,
        @NotBlank String version,
        @Valid @NotNull Cors cors,
        @Valid @NotNull AiService aiService) {

    public record Cors(@NotEmpty List<String> allowedOrigins) {}

    public record AiService(
            @NotNull URI url,
            @NotBlank String token,
            @NotNull Duration connectTimeout,
            @NotNull Duration readTimeout) {}
}
