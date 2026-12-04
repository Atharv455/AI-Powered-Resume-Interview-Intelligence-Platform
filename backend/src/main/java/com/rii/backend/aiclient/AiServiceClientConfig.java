package com.rii.backend.aiclient;

import com.rii.backend.common.web.RequestIdFilter;
import com.rii.backend.config.AppProperties;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.ClientHttpRequestFactorySettings;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

@Configuration
class AiServiceClientConfig {

    static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";

    @Bean
    RestClient aiServiceRestClient(RestClient.Builder builder, AppProperties props) {
        AppProperties.AiService ai = props.aiService();
        ClientHttpRequestFactorySettings timeouts = ClientHttpRequestFactorySettings.defaults()
                .withConnectTimeout(ai.connectTimeout())
                .withReadTimeout(ai.readTimeout());
        builder.requestFactory(ClientHttpRequestFactoryBuilder.detect().build(timeouts));
        return create(builder, ai);
    }

    /** Base URL, internal auth header and request-id propagation; shared with tests. */
    static RestClient create(RestClient.Builder builder, AppProperties.AiService ai) {
        return builder.baseUrl(ai.url().toString())
                .defaultHeader(INTERNAL_TOKEN_HEADER, ai.token())
                .requestInterceptor((request, body, execution) -> {
                    String requestId = RequestIdFilter.current();
                    if (requestId != null) {
                        request.getHeaders().set(RequestIdFilter.HEADER, requestId);
                    }
                    return execution.execute(request, body);
                })
                .build();
    }
}
