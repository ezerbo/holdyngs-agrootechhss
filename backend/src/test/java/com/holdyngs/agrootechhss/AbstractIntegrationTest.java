package com.holdyngs.agrootechhss;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class AbstractIntegrationTest {

    /**
     * Singleton container: started once per JVM and left running (Ryuk reaps it at exit).
     * It must NOT be a JUnit-managed @Container — that lifecycle stops the database after the
     * first test class, while the Spring context is cached and reused by the next one.
     */
    protected static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("postgis/postgis:16-3.4").asCompatibleSubstituteFor("postgres"));

    static {
        POSTGRES.start();
    }

    @Autowired
    protected TestRestTemplate rest;

    @Autowired
    protected com.holdyngs.agrootechhss.repo.UserRepository users;

    /** Analyses cannot be launched from an unverified address; most tests don't test that gate. */
    protected void markEmailVerified(String email) {
        com.holdyngs.agrootechhss.domain.User u = users.findByEmail(email.toLowerCase()).orElseThrow();
        u.setEmailVerifiedAt(java.time.OffsetDateTime.now());
        users.save(u);
    }

    /** The default request factory rejects PATCH, which the internal job callback uses. */
    @BeforeEach
    void enablePatch() {
        rest.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @DynamicPropertySource
    static void overrideProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }
}
